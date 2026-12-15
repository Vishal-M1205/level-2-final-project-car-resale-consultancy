# Car Resale Consultancy Platform

A full-stack web application for managing used car resale operations, physical vehicle inspections, marketplace listings, and resale transactions. The platform supports three distinct user roles—**Customer** (buyers and sellers), **Consultant** (vehicle inspectors), and **Admin** (platform managers)—with a FastAPI + PostgreSQL backend and a modular Bootstrap + jQuery frontend.

---

## Default Admin Login

The default administrator account is automatically seeded on backend startup by `backend/app/scripts/create_admin.py`:

- **Source File:** `backend/app/scripts/create_admin.py`
- **Email:** `admin@example.com`
- **Password:** `AdminPassword@123`
- **Phone:** `9999999999`

If you want to change the default admin credentials, edit `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_PHONE` in `backend/app/scripts/create_admin.py` before starting the backend server.

---

## Tech Stack

### Backend
- **Framework:** FastAPI (Python 3.12+)
- **Database & ORM:** PostgreSQL with SQLAlchemy 2.0 (Async via `asyncpg`) and Alembic migrations
- **Validation & Settings:** Pydantic v2 and `pydantic-settings`
- **Authentication & Security:** PyJWT (HS256 access and refresh tokens), Argon2id password hashing (`pwdlib`), OAuth2 scopes, and live database role verification
- **File & Image Verification:** `aiofiles` for async file I/O and Pillow (`PIL`) for image integrity verification
- **Rate Limiting:** SlowAPI with the `moving-window` strategy (`limits`)
- **Email & HTTP Client:** Mailjet API via `httpx.AsyncClient` executed in FastAPI `BackgroundTasks`
- **Testing & Linting:** `pytest`, `psycopg`, `unittest.mock`, and `ruff`

### Frontend
- **Core:** HTML5, CSS3, Bootstrap 5, jQuery
- **Validation & UX:** jQuery Validate (`additional-methods`), Toastr notifications, SweetAlert2 confirmation dialogs, Select2 searchable dropdowns, and Font Awesome icons
- **Architecture:** Modular Single-Responsibility scripts separating API endpoints (`api.js`), auth flows (`auth.js`), shared utilities/helpers (`utils.js`), and role-specific page controllers

---

## Business Workflow (Text Overview)

1. **User Onboarding:** Customers register publicly via the Sign Up modal (or `/api/auth/register/user`). Admins register Consultants via the Admin Users page (or `/api/auth/register/consultant`). All users authenticate via OAuth2 login to receive JWT access and refresh tokens.
2. **Vehicle Submission & Compliance:** A Customer submits a vehicle with its specifications (brand, model, variant, registration number, year, fuel, transmission, kilometers driven, ownership count, seating capacity, and expected price). The vehicle starts in `submitted` status and automatically creates an unassigned `PENDING` inspection record. The seller must upload three mandatory PDF documents: `RC`, `INSURANCE`, and `PUC`.
3. **Consultant Inspection & Photos:** Consultants browse unassigned `PENDING` inspections in the Inspection Queue, preview the vehicle details and PDF documents, and claim an inspection atomically. While the vehicle is in `submitted` status, the claiming consultant (or Admin anytime) can upload vehicle photos. The consultant then submits condition ratings (`condition`, `engine_condition`, `exterior_condition`, `interior_condition`), `accident_history`, `inspection_notes`, and `estimated_market_value`, transitioning the inspection to `COMPLETED`.
4. **Admin Decision & Marketplace Listing:** Admins review the vehicle, its completed inspection report, uploaded PDFs, and photos. Approving the vehicle verifies that all mandatory documents are present and the inspection is completed, transitions the vehicle to `approved`, and automatically publishes an `ACTIVE` marketplace listing priced at the consultant's `estimated_market_value`. Admins can also reject or request resubmission (`resubmit` reopens the vehicle and resets the inspection).
5. **Marketplace & Resale Transactions:** Customers browse `ACTIVE` listings in the Marketplace with vehicle photos and see the active Admin's contact phone number for buying inquiries. When a deal is finalized, an Admin records a resale transaction linking the listing, buyer, seller, and optional consultant. Recording a `CONFIRMED` or `DELIVERED` deal marks the listing `SOLD` and the vehicle `sold`; cancelling a transaction restores the listing to `ACTIVE` and the vehicle to `approved`.

---

## Backend Architecture & Features

- **Layered Clean Architecture:** Routes (`app/api/routes/`) handle HTTP parsing and scope checks; Services (`app/services/`) enforce business rules and atomic `async with session.begin():` transactions; Repositories (`app/repositories/`) encapsulate SQLAlchemy queries behind abstract interfaces.
- **Role-Based Access Control (RBAC):** OAuth2 bearer JWT tokens encode user identity and scopes (`ROLE_SCOPES` in `app/core/scopes.py`). `get_current_user` also verifies the user's current active status and live role in the database on every protected request.
- **File & Image Validation:**
  - PDF documents (`RC`, `INSURANCE`, `PUC`) are checked for `.pdf` extension, MIME type, and maximum 5 MB size, stored under `uploads/vehicles/{vehicle_id}/documents/`.
  - Vehicle photos (`JPG`, `JPEG`, `PNG`, `WEBP`, max 5 MB) are verified using Pillow (`Image.open(...).verify()`) to reject corrupted or disguised files, stored under `uploads/vehicles/{vehicle_id}/images/`.
  - Uploaded assets are served via FastAPI `StaticFiles` at `/uploads`.
- **Rate Limiting:** Configured in `app/core/rate_limiter.py` using SlowAPI's `moving-window` strategy (`100/minute` global default, `5/minute` on `/api/auth/login` and `/api/auth/register/user`, `10/minute` on `/api/auth/refresh`, and `20/minute` on document/image uploads).
- **Email & Observability:** Mailjet emails (welcome, vehicle approval/rejection/resubmit, inspection cancellation, transaction confirmation/update) run in `BackgroundTasks` with retry handling. `RequestLoggingMiddleware` attaches an `X-Correlation-ID` header and logs request duration.

---

## Backend API Routes

### System & Health
- `GET /` — Returns basic API service information.
- `GET /api/health` — Health check endpoint returning server status.

### Authentication (`/api/auth`)
- `POST /api/auth/register/user` — Public customer registration; sends welcome email (`5/minute` rate limit).
- `POST /api/auth/register/consultant` — Admin-only consultant registration (`user:create` scope).
- `POST /api/auth/login` — OAuth2 password login returning access and refresh JWT tokens (`5/minute` rate limit).
- `POST /api/auth/refresh` — Exchanges a valid refresh token for new tokens (`10/minute` rate limit).

### Users (`/api/users`)
- `GET /api/users/` — Admin-only paginated user list with search (name, email, phone), role, and active status filters (`user:read`).
- `GET /api/users/me` — Returns the currently authenticated user's profile (`user:read_own`).
- `PATCH /api/users/me` — Updates the currently authenticated user's own profile (`user:update_own`).
- `GET /api/users/{user_id}` — Retrieves a specific user by ID (`user:read`).
- `PATCH /api/users/{user_id}` — Admin updates a user's details or active status (`user:update`).
- `DELETE /api/users/{user_id}` — Admin soft-deletes a user (`user:delete`).

### Vehicles (`/api/vehicles`)
- `POST /api/vehicles/` — Customer submits a new vehicle for inspection and resale (`vehicle:create`).
- `GET /api/vehicles/` — Lists vehicles with pagination and filters for brand/registration search, status, fuel type, transmission, and seller ID (`vehicle:read_own`; Customers see only their own vehicles, Consultants/Admins see all).
- `GET /api/vehicles/{vehicle_id}` — Retrieves details for a specific vehicle (`vehicle:read_own`).
- `PATCH /api/vehicles/{vehicle_id}` — Updates a submitted vehicle's details (`vehicle:update_own`).
- `DELETE /api/vehicles/{vehicle_id}` — Soft-deactivates a vehicle (`vehicle:delete_own`).
- `PATCH /api/vehicles/{vehicle_id}/decision` — Admin approves, rejects, or requests resubmission for a vehicle (`vehicle:update`), triggering listing creation and email notification.
- `POST /api/vehicles/{vehicle_id}/documents` — Uploads or replaces a vehicle PDF document (`RC`, `INSURANCE`, or `PUC`) (`vehicle:update_own`, `20/minute` rate limit).
- `GET /api/vehicles/{vehicle_id}/documents` — Lists all uploaded documents for a vehicle (`vehicle:read_own`; Customers restricted to own vehicles).
- `DELETE /api/vehicles/{vehicle_id}/documents/{document_type}` — Deletes a document while the vehicle is in `submitted` status (`vehicle:update_own`).
- `GET /api/vehicles/{vehicle_id}/images` — Lists all uploaded photos for a vehicle (`vehicle:read_own`).

### Vehicle Inspections (`/api/vehicle-inspections`)
- `GET /api/vehicle-inspections/` — Lists inspections with filters (`status`, `is_claimed`, `vehicle_id`, brand/registration search) and pagination (`inspection:read`).
- `GET /api/vehicle-inspections/my-inspections` — Lists inspections belonging to the current customer's vehicles or claimed by the current consultant (`inspection:read_own`).
- `GET /api/vehicle-inspections/{inspection_id}` — Retrieves full inspection details including vehicle, consultant, documents, and photos (`inspection:read_own`).
- `POST /api/vehicle-inspections/{inspection_id}/claim` — Consultant claims an unassigned `PENDING` inspection (`inspection:claim`).
- `POST /api/vehicle-inspections/{inspection_id}/unclaim` — Consultant releases a claimed `PENDING` inspection back to the queue (`inspection:claim`).
- `PATCH /api/vehicle-inspections/{inspection_id}/cancel` — Admin cancels an inspection and rejects the linked vehicle (`inspection:update`).
- `PUT /api/vehicle-inspections/{inspection_id}` — Consultant submits or updates inspection ratings, notes, and `estimated_market_value` (`inspection:update`).
- `POST /api/vehicle-inspections/{inspection_id}/images` — Uploads one or more vehicle photos; allowed for the claiming consultant when the vehicle is `submitted`, or Admin anytime (`inspection:update`, `20/minute` rate limit).
- `DELETE /api/vehicle-inspections/{inspection_id}/images/{image_id}` — Deletes a vehicle photo (`inspection:update`).

### Vehicle Listings (`/api/listings`)
- `GET /api/listings/` — Paginated marketplace listings with status, search (brand/model/registration), and min/max price filters, plus `admin_contact_phone` (`listing:read`).
- `GET /api/listings/{listing_id}` — Retrieves a single listing with complete vehicle specs, photos, and `admin_contact_phone` (`listing:read`).
- `PATCH /api/listings/{listing_id}` — Admin updates listing status (`ACTIVE`/`INACTIVE`), listed price, or description (`listing:update`).

### Resale Transactions (`/api/resale-transactions`)
- `POST /api/resale-transactions/` — Admin records a new resale deal (`transaction:create`).
- `GET /api/resale-transactions/` — Lists transactions with `status`, `from_date`, `to_date`, and pagination filters; Customers see their buyer/seller deals, Consultants see their facilitated deals, Admins see all (`transaction:read`).
- `PATCH /api/resale-transactions/{transaction_id}` — Admin updates transaction status (`DELIVERED`/`CANCELLED`), final price, delivery date, or notes (`transaction:update`).

---

## Frontend Architecture & Features

### Shared Modules (`frontend/scripts/`)
- `api.js` — Central `API_BASE_URL` (`http://127.0.0.1:8000`) and `API_ENDPOINTS` map grouped by backend router.
- `auth.js` — Login and Customer Sign Up modal handlers, strict email regex aligned with Pydantic `EmailStr`, DOB-to-age conversion (18–100 years), and role-based dashboard redirection.
- `utils.js` — `authFetch` with automatic JWT refresh on `401`, HTML escaping (`escapeHtml`), currency/date formatting, status badges, shared PDF document list/badge renderers (opening PDFs in a new tab), vehicle photo gallery renderer, password eye-toggle handler, and jQuery Validate custom rules.

### Landing Page (`frontend/index.html`)
- Clean introductory landing page with Login and Customer Sign Up modals, client-side validation, Toastr feedback, and password visibility toggle buttons.

### Customer Workspace (`frontend/pages/customer/`)
- **Dashboard (`dashboard.html`):** Summary metrics and quick navigation links.
- **My Vehicles (`my-vehicles.html`):** Paginated vehicle table with search/fuel/transmission/status filters and **Submitted Date** column; submit new vehicles; edit or deactivate submissions; upload, view (new-tab PDF), and delete `RC`, `INSURANCE`, and `PUC` documents.
- **My Inspections (`inspections.html`):** View inspection status, consultant details, ratings, market valuation, clickable document PDFs, and the **Vehicle Photos** gallery even before marketplace listing.
- **Marketplace (`marketplace.html`):** Card grid with cover photos, search/price/status filters, detail modal with full photo gallery, and live Admin contact phone (`tel:` link) for buying inquiries on every card and modal.
- **Transactions (`transactions.html`):** View buyer and seller deals with status and `From Date` / `To Date` filters, plus detail modal.
- **Profile (`profile.html`):** View and update personal profile details.

### Consultant Workspace (`frontend/pages/consultant/`)
- **Dashboard (`dashboard.html`):** Summary of pending queue and assigned inspections.
- **Inspection Queue (`queue.html`):** Browse unassigned `PENDING` inspections with search filters, preview vehicle specs and PDF documents (new-tab view), and claim inspections.
- **My Inspections (`my-inspections.html`):** View claimed/completed inspections with clickable document links, submit or update inspection ratings and market valuation, and upload/delete vehicle photos.
- **Vehicles (`vehicles.html`):** Read-only vehicle directory with search/filters, **Submitted Date** column, and details modal with clickable PDF documents.
- **Transactions (`transactions.html`):** View facilitated resale deals with status and date-range filters.
- **Profile (`profile.html`):** View and update personal profile details.

### Admin Workspace (`frontend/pages/admin/`)
- **Dashboard (`dashboard.html`):** Platform-wide summary counts and quick actions.
- **Users (`users.html`):** Search/filter users, register new Consultants (with DOB-to-age validation and password eye toggle), edit user details/roles, and deactivate users.
- **Vehicles (`vehicles.html`):** Filter vehicles by brand/registration, status, fuel, transmission, or seller ID; view **Submitted Date**, vehicle photos, clickable PDF documents, and completed inspection reports; make `APPROVED`, `REJECTED`, or `RESUBMIT` decisions; deactivate vehicles.
- **Inspections (`inspections.html`):** Filter and inspect all inspections, view clickable document links, edit/cancel inspections, and upload/delete vehicle photos anytime.
- **Listings (`listings.html`):** Filter marketplace listings, view listing/vehicle details and uploaded PDF documents in a modal, and edit listing status, price, or description.
- **Transactions (`transactions.html`):** Record new deals using searchable Select2 dropdowns (for active listings, buyers, and consultants), filter deals by status and `From Date` / `To Date`, and update delivery status, final price, or cancel deals.

---

## Project Structure

- `README.md` — Project documentation
- `backend/`
  - `app/main.py` — FastAPI app entry point, middleware, exception handlers, static `/uploads` mount, and lifespan setup
  - `app/core/` — Configuration (`config.py`), JWT security (`security.py`), OAuth2 scopes (`scopes.py`), constants (`constants.py`), and SlowAPI moving-window limiter (`rate_limiter.py`)
  - `app/api/routes/` — Route handlers for `auth`, `user`, `vehicle`, `vehicle_inspection`, `vehicle_listing`, and `resale_transaction`
  - `app/api/dependencies/` — Dependency injection and `get_current_user`
  - `app/models/` — SQLAlchemy ORM models
  - `app/schemas/` — Pydantic request/response schemas
  - `app/repositories/` — Interfaces and async PostgreSQL implementations
  - `app/services/` — Business logic and transaction management
  - `app/middleware/` — Request logging middleware with correlation IDs
  - `app/utilities/` — File/image validation (`file_handler.py`) and logging setup
  - `app/scripts/` — Startup admin seeder (`create_admin.py`)
  - `migration/` — Alembic database migrations
  - `tests/` — Unit tests (`tests/unit-test/`) and API tests (`tests/api-test/`)
- `frontend/`
  - `index.html` — Landing page with Login and Customer Sign Up modals
  - `pages/` — Role-separated HTML pages (`admin/`, `consultant/`, `customer/`)
  - `scripts/` — Modular JS (`api.js`, `auth.js`, `utils.js`, and role subdirectories)
  - `styles/` — Custom CSS (`index.css`, `dashboard.css`)
  - `assets/` — Static images

---

## Setup and Running

### 1. Backend
1. Create and activate a Python virtual environment at the project root, then install dependencies:
   ```bash
   pip install -r backend/requirements.txt
   ```
2. Create `backend/.env` with your PostgreSQL connection settings, JWT secret, and Mailjet credentials.
3. Run Alembic migrations from `backend/`:
   ```bash
   alembic upgrade head
   ```
4. Start the FastAPI server from `backend/`:
   ```bash
   uvicorn app.main:app --reload
   ```
   The API runs at `http://127.0.0.1:8000` and interactive Swagger documentation is available at `http://127.0.0.1:8000/docs`.

### 2. Frontend
Serve the `frontend/` directory using VS Code Live Server or Python's built-in HTTP server from the project root:
```bash
python -m http.server 5500 --directory frontend
```
Open `http://127.0.0.1:5500` in your browser.

---

## Linting and Testing (Backend)

Run from `backend/`:
```bash
ruff check .
pytest
```

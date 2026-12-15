$(document).ready(function () {
    const auth = requireRole(["CUSTOMER"]);
    if (!auth) return;

    let currentPage = 1;
    let totalPages = 1;

    async function loadMarketplace() {
        const params = new URLSearchParams({ page: String(currentPage), limit: "9" });
        const status = $("#filterMarketStatus").val();
        const search = $("#filterMarketSearch").val().trim();
        const minPrice = $("#filterMarketMinPrice").val().trim();
        const maxPrice = $("#filterMarketMaxPrice").val().trim();

        if (status) params.set("status", status);
        if (search) params.set("search", search);
        if (minPrice) params.set("min_price", minPrice);
        if (maxPrice) params.set("max_price", maxPrice);

        try {
            const res = await authFetch(`${API_ENDPOINTS.LISTINGS.LIST}?${params.toString()}`);
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                toastr.error(extractErrorMessage(data, "Failed to load marketplace listings."));
                return;
            }
            totalPages = data.total_pages || 1;
            renderListingsGrid(data.listings || [], data.admin_contact_phone);
            $("#marketplacePaginationInfo").text(
                `Page ${data.page} of ${Math.max(totalPages, 1)} (${data.total_listings} cars)`
            );
            $("#prevMarketPage").prop("disabled", currentPage <= 1);
            $("#nextMarketPage").prop("disabled", currentPage >= totalPages);
        } catch {
            toastr.error("Unable to fetch marketplace listings.");
        }
    }

    function renderListingsGrid(listings, adminPhone = null) {
        const $grid = $("#marketplaceGrid");
        if (!listings.length) {
            $grid.html(
                '<div class="col-12"><div class="panel-card p-5 text-center text-muted">No matching vehicles found in the marketplace.</div></div>'
            );
            return;
        }

        const cards = listings
            .map((l) => {
                const v = l.vehicle || {};
                const title = v.brand
                    ? `${escapeHtml(v.brand)} ${escapeHtml(v.model)} ${escapeHtml(v.variant || "")}`
                    : `Listing #${l.id}`;
                const km = v.kilometers_driven !== undefined ? `${Number(v.kilometers_driven).toLocaleString("en-IN")} km` : "-";
                const coverImg =
                    v.images && v.images.length
                        ? `<img src="${API_BASE_URL}${escapeHtml(v.images[0].image_url)}" alt="${title}"
                               class="rounded mb-3" style="height: 180px; width: 100%; object-fit: cover;">`
                        : "";

                return `
                <div class="col">
                    <div class="panel-card p-4 h-100 d-flex flex-column justify-content-between">
                        <div>
                            ${coverImg}
                            <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                                <h2 class="h6 fw-bold text-primary-dark mb-0">${title}</h2>
                                ${renderStatusBadge(l.status)}
                            </div>
                            <div class="text-muted small mb-3">
                                ${v.manufacturing_year || "-"} &middot; <code>${escapeHtml(v.registration_number || "-")}</code>
                            </div>
                            <div class="d-flex flex-wrap gap-2 mb-3 small text-muted">
                                <span class="badge text-bg-light border">${escapeHtml(v.fuel_type || "-")}</span>
                                <span class="badge text-bg-light border">${escapeHtml(v.transmission || "-")}</span>
                                <span class="badge text-bg-light border">${km}</span>
                                <span class="badge text-bg-light border">${v.seating_capacity || "-"} Seats</span>
                            </div>
                            <p class="text-muted small mb-3">${escapeHtml(l.listing_description || "Inspected & verified vehicle.")}</p>
                        </div>
                        <div class="pt-3 border-top d-flex justify-content-between align-items-center">
                            <span class="fs-5 fw-bold text-primary-dark">${formatCurrency(l.listed_price)}</span>
                            <button type="button" class="btn btn-outline-primary btn-sm view-listing-btn" data-id="${l.id}">
                                <i class="fa-solid fa-eye me-1"></i>Details
                            </button>
                        </div>
                        ${
                            adminPhone
                                ? `<div class="mt-2 pt-2 border-top small text-muted">
                                       <i class="fa-solid fa-phone text-primary me-1"></i>To buy or for queries, contact Admin:
                                       <a href="tel:${escapeHtml(adminPhone)}" class="fw-semibold text-decoration-none">${escapeHtml(adminPhone)}</a>
                                   </div>`
                                : ""
                        }
                    </div>
                </div>`;
            })
            .join("");

        $grid.html(cards);
    }

    $("#marketplaceFilterForm").on("submit", function (e) {
        e.preventDefault();
        currentPage = 1;
        loadMarketplace();
    });

    $("#resetMarketFilters").on("click", function () {
        $("#marketplaceFilterForm")[0].reset();
        $("#filterMarketStatus").val("ACTIVE");
        currentPage = 1;
        loadMarketplace();
    });

    $("#prevMarketPage").on("click", function () {
        if (currentPage > 1) {
            currentPage--;
            loadMarketplace();
        }
    });

    $("#nextMarketPage").on("click", function () {
        if (currentPage < totalPages) {
            currentPage++;
            loadMarketplace();
        }
    });

    $(document).on("click", ".view-listing-btn", async function () {
        const listingId = $(this).data("id");
        $("#listingDetailsContent").html('<p class="text-muted mb-0">Loading...</p>');
        new bootstrap.Modal(document.getElementById("listingDetailsModal")).show();

        try {
            const res = await authFetch(API_ENDPOINTS.LISTINGS.BY_ID(listingId));
            const l = await res.json().catch(() => null);
            if (!res.ok || !l) {
                $("#listingDetailsContent").html('<p class="text-danger mb-0">Failed to load listing details.</p>');
                return;
            }
            const v = l.vehicle || {};
            const galleryHtml =
                v.images && v.images.length
                    ? `<div class="row g-2 mb-3">
                           ${v.images
                               .map(
                                   (img) =>
                                       `<div class="col-6 col-md-4">
                                            <img src="${API_BASE_URL}${escapeHtml(img.image_url)}" alt="${escapeHtml(img.original_filename)}"
                                                class="img-fluid rounded border" style="height: 120px; width: 100%; object-fit: cover;">
                                        </div>`
                               )
                               .join("")}
                       </div>`
                    : "";

            $("#listingDetailsContent").html(`
                ${galleryHtml}
                <div class="d-flex justify-content-between align-items-center mb-3">
                    <div>
                        <h6 class="fw-bold text-primary-dark mb-1">${escapeHtml(v.brand || "")} ${escapeHtml(v.model || "")} ${escapeHtml(v.variant || "")}</h6>
                        <span class="text-muted small">Listing #${l.id} &middot; Listed on ${formatDate(l.listed_at)}</span>
                    </div>
                    <div class="text-end">
                        <div class="fs-5 fw-bold text-primary-dark">${formatCurrency(l.listed_price)}</div>
                        ${renderStatusBadge(l.status)}
                    </div>
                </div>
                <div class="row g-2 small border-top pt-3">
                    <div class="col-md-6"><strong>Registration Number:</strong> <code>${escapeHtml(v.registration_number || "-")}</code></div>
                    <div class="col-md-6"><strong>Manufacturing Year:</strong> ${v.manufacturing_year || "-"}</div>
                    <div class="col-md-6"><strong>Fuel Type:</strong> ${escapeHtml(v.fuel_type || "-")}</div>
                    <div class="col-md-6"><strong>Transmission:</strong> ${escapeHtml(v.transmission || "-")}</div>
                    <div class="col-md-6"><strong>Kilometers Driven:</strong> ${v.kilometers_driven !== undefined ? Number(v.kilometers_driven).toLocaleString("en-IN") + " km" : "-"}</div>
                    <div class="col-md-6"><strong>Ownership Count:</strong> ${v.ownership_count || "-"}</div>
                    <div class="col-md-6"><strong>Seating Capacity:</strong> ${v.seating_capacity || "-"}</div>
                    <div class="col-12 mt-2"><strong>Listing Description:</strong><br>${escapeHtml(l.listing_description || "-")}</div>
                </div>
                ${
                    l.admin_contact_phone
                        ? `<div class="alert alert-info mt-3 mb-0 py-2 small d-flex align-items-center gap-2">
                               <i class="fa-solid fa-phone"></i>
                               <span>Interested in buying this car or have queries? Contact our Admin at
                                   <a href="tel:${escapeHtml(l.admin_contact_phone)}" class="fw-bold text-decoration-none">${escapeHtml(l.admin_contact_phone)}</a>
                               </span>
                           </div>`
                        : ""
                }
            `);
        } catch {
            $("#listingDetailsContent").html('<p class="text-danger mb-0">Unable to reach server.</p>');
        }
    });

    loadMarketplace();
});

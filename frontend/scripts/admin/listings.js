$(document).ready(function () {
    const auth = requireRole(["ADMIN"]);
    if (!auth) return;

    let currentPage = 1;
    let totalPages = 1;
    let cachedListings = [];

    async function loadListings() {
        const params = new URLSearchParams({ page: String(currentPage), limit: "10" });
        const status = $("#filterListingStatus").val();
        const search = $("#filterListingSearch").val().trim();
        const minPrice = $("#filterListingMinPrice").val().trim();
        const maxPrice = $("#filterListingMaxPrice").val().trim();

        if (status) params.set("status", status);
        if (search) params.set("search", search);
        if (minPrice) params.set("min_price", minPrice);
        if (maxPrice) params.set("max_price", maxPrice);

        try {
            const res = await authFetch(`${API_ENDPOINTS.LISTINGS.LIST}?${params.toString()}`);
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                toastr.error(extractErrorMessage(data, "Failed to load listings."));
                return;
            }
            cachedListings = data.listings || [];
            totalPages = data.total_pages || 1;
            renderListingsTable(cachedListings);
            $("#listingsPaginationInfo").text(
                `Page ${data.page} of ${Math.max(totalPages, 1)} (${data.total_listings} listings)`
            );
            $("#prevListingsPage").prop("disabled", currentPage <= 1);
            $("#nextListingsPage").prop("disabled", currentPage >= totalPages);
        } catch {
            toastr.error("Unable to fetch listings.");
        }
    }

    function renderListingsTable(listings) {
        const $tbody = $("#listingsTableBody");
        if (!listings.length) {
            $tbody.html('<tr><td colspan="7" class="text-center text-muted py-4">No listings found.</td></tr>');
            return;
        }

        const rows = listings
            .map((l) => {
                const vehicleName = l.vehicle
                    ? `${escapeHtml(l.vehicle.brand)} ${escapeHtml(l.vehicle.model)} (${l.vehicle.manufacturing_year})`
                    : `Vehicle #${l.vehicle_id}`;
                const regNo = l.vehicle ? escapeHtml(l.vehicle.registration_number) : "-";
                const viewBtn = `<button class="btn btn-outline-secondary btn-sm view-listing-btn" data-id="${l.id}" title="View Details & Documents">
                                   <i class="fa-solid fa-eye"></i>
                               </button>`;
                const editBtn =
                    l.status !== "SOLD"
                        ? `<button class="btn btn-outline-primary btn-sm edit-listing-btn" data-id="${l.id}" title="Edit Listing">
                               <i class="fa-solid fa-pen"></i>
                           </button>`
                        : '<span class="text-muted small ms-1">Sold</span>';

                return `
                <tr>
                    <td>#${l.id}</td>
                    <td>${vehicleName}</td>
                    <td><code>${regNo}</code></td>
                    <td>${formatCurrency(l.listed_price)}</td>
                    <td>${renderStatusBadge(l.status)}</td>
                    <td>${formatDate(l.listed_at)}</td>
                    <td class="text-end">${viewBtn} ${editBtn}</td>
                </tr>`;
            })
            .join("");

        $tbody.html(rows);
    }

    $("#listingFilterForm").on("submit", function (e) {
        e.preventDefault();
        currentPage = 1;
        loadListings();
    });

    $("#resetListingFilters").on("click", function () {
        $("#listingFilterForm")[0].reset();
        currentPage = 1;
        loadListings();
    });

    $("#prevListingsPage").on("click", function () {
        if (currentPage > 1) {
            currentPage--;
            loadListings();
        }
    });

    $("#nextListingsPage").on("click", function () {
        if (currentPage < totalPages) {
            currentPage++;
            loadListings();
        }
    });

    $(document).on("click", ".view-listing-btn", async function () {
        const listingId = Number($(this).data("id"));
        const listing = cachedListings.find((l) => l.id === listingId);
        if (!listing) return;

        $("#adminListingDetailsContent").html('<p class="text-muted mb-0">Loading listing details...</p>');
        new bootstrap.Modal(document.getElementById("adminListingDetailsModal")).show();

        try {
            const dRes = await authFetch(API_ENDPOINTS.VEHICLES.DOCUMENTS(listing.vehicle_id));
            const docs = dRes.ok ? await dRes.json() : [];
            const v = listing.vehicle || {};
            const docsHtml = renderDocumentListHtml(docs);

            $("#adminListingDetailsContent").html(`
                <div class="row g-2 mb-3 small">
                    <div class="col-md-6"><strong>Listing ID:</strong> #${listing.id}</div>
                    <div class="col-md-6"><strong>Status:</strong> ${renderStatusBadge(listing.status)}</div>
                    <div class="col-md-6"><strong>Vehicle:</strong> ${escapeHtml(v.brand || "")} ${escapeHtml(v.model || "")} ${escapeHtml(v.variant || "")}</div>
                    <div class="col-md-6"><strong>Reg. Number:</strong> <code>${escapeHtml(v.registration_number || "-")}</code></div>
                    <div class="col-md-6"><strong>Listed Price:</strong> ${formatCurrency(listing.listed_price)}</div>
                    <div class="col-md-6"><strong>Listed At:</strong> ${formatDate(listing.listed_at)}</div>
                    <div class="col-12"><strong>Listing Description:</strong> ${escapeHtml(listing.listing_description || "-")}</div>
                </div>
                <h6 class="fw-bold text-primary-dark">Uploaded Documents</h6>
                <ul class="list-group list-group-flush border rounded">${docsHtml}</ul>
            `);
        } catch {
            $("#adminListingDetailsContent").html('<p class="text-danger mb-0">Unable to reach server.</p>');
        }
    });

    $(document).on("click", ".edit-listing-btn", function () {
        const listingId = Number($(this).data("id"));
        const listing = cachedListings.find((l) => l.id === listingId);
        if (!listing) return;

        $("#editListingId").val(listing.id);
        $("#editListingStatus").val(listing.status);
        $("#editListingPrice").val(listing.listed_price);
        $("#editListingDescription").val(listing.listing_description || "");

        new bootstrap.Modal(document.getElementById("editListingModal")).show();
    });

    $("#editListingForm").validate({
        ...BOOTSTRAP_VALIDATION_CONFIG,
        rules: {
            listed_price: { required: true, number: true, min: 1 },
        },
        submitHandler: function (form, event) {
            if (event) event.preventDefault();
            const listingId = $("#editListingId").val();
            const $btn = $("#editListingSubmitBtn");
            $btn.prop("disabled", true).text("Saving...");

            const payload = {
                status: $("#editListingStatus").val(),
                listed_price: Number($("#editListingPrice").val()),
                listing_description: $("#editListingDescription").val().trim(),
            };

            (async () => {
                try {
                    const res = await authFetch(API_ENDPOINTS.LISTINGS.UPDATE(listingId), {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(payload),
                    });
                    const data = await res.json().catch(() => null);
                    if (!res.ok) {
                        toastr.error(extractErrorMessage(data, "Failed to update listing."));
                        return;
                    }
                    bootstrap.Modal.getInstance(document.getElementById("editListingModal"))?.hide();
                    toastr.success("Listing updated.");
                    loadListings();
                } catch {
                    toastr.error("Unable to reach server.");
                } finally {
                    $btn.prop("disabled", false).text("Save Changes");
                }
            })();
            return false;
        },
    });

    loadListings();
});

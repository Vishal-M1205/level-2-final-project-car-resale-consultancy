$(document).ready(function () {
    const auth = requireRole(["CONSULTANT"]);
    if (!auth) return;

    let currentPage = 1;
    let totalPages = 1;

    async function loadVehicles() {
        const params = new URLSearchParams({ page: String(currentPage), limit: "10" });
        const status = $("#filterConsVehicleStatus").val();
        const brand = $("#filterConsVehicleBrand").val().trim();
        const fuel = $("#filterConsVehicleFuel").val();
        const transmission = $("#filterConsVehicleTransmission").val();

        if (status) params.set("status", status);
        if (brand) params.set("brand", brand);
        if (fuel) params.set("fuel_type", fuel);
        if (transmission) params.set("transmission", transmission);

        try {
            const res = await authFetch(`${API_ENDPOINTS.VEHICLES.LIST}?${params.toString()}`);
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                toastr.error(extractErrorMessage(data, "Failed to load vehicles."));
                return;
            }
            totalPages = data.total_pages || 1;
            renderVehiclesTable(data.vehicles || []);
            $("#consVehiclesPaginationInfo").text(
                `Page ${data.page} of ${Math.max(totalPages, 1)} (${data.total_vehicles} vehicles)`
            );
            $("#prevConsVehiclesPage").prop("disabled", currentPage <= 1);
            $("#nextConsVehiclesPage").prop("disabled", currentPage >= totalPages);
        } catch {
            toastr.error("Unable to fetch vehicles.");
        }
    }

    function renderVehiclesTable(vehicles) {
        const $tbody = $("#consultantVehiclesTableBody");
        if (!vehicles.length) {
            $tbody.html('<tr><td colspan="8" class="text-center text-muted py-4">No vehicles found.</td></tr>');
            return;
        }

        const rows = vehicles
            .map(
                (v) => `
            <tr>
                <td>#${v.id}</td>
                <td>${escapeHtml(v.brand)} ${escapeHtml(v.model)} ${escapeHtml(v.variant || "")}</td>
                <td><code>${escapeHtml(v.registration_number)}</code></td>
                <td>${v.manufacturing_year}</td>
                <td>${escapeHtml(v.fuel_type)} / ${escapeHtml(v.transmission)}</td>
                <td>${formatCurrency(v.expected_price)}</td>
                <td>${renderStatusBadge(v.status)}</td>
                <td class="text-end">
                    <button type="button" class="btn btn-outline-primary btn-sm view-cons-vehicle-btn" data-id="${v.id}">
                        <i class="fa-solid fa-eye me-1"></i>View
                    </button>
                </td>
            </tr>`
            )
            .join("");

        $tbody.html(rows);
    }

    $("#consultantVehicleFilterForm").on("submit", function (e) {
        e.preventDefault();
        currentPage = 1;
        loadVehicles();
    });

    $("#resetConsVehicleFilters").on("click", function () {
        $("#consultantVehicleFilterForm")[0].reset();
        currentPage = 1;
        loadVehicles();
    });

    $("#prevConsVehiclesPage").on("click", function () {
        if (currentPage > 1) {
            currentPage--;
            loadVehicles();
        }
    });

    $("#nextConsVehiclesPage").on("click", function () {
        if (currentPage < totalPages) {
            currentPage++;
            loadVehicles();
        }
    });

    $(document).on("click", ".view-cons-vehicle-btn", async function () {
        const vehicleId = $(this).data("id");
        $("#consVehicleDetailsContent").html('<p class="text-muted mb-0">Loading...</p>');
        new bootstrap.Modal(document.getElementById("consVehicleDetailsModal")).show();

        try {
            const [vRes, dRes] = await Promise.all([
                authFetch(API_ENDPOINTS.VEHICLES.BY_ID(vehicleId)),
                authFetch(API_ENDPOINTS.VEHICLES.DOCUMENTS(vehicleId)),
            ]);
            const v = await vRes.json().catch(() => null);
            const docs = dRes.ok ? await dRes.json() : [];

            if (!vRes.ok || !v) {
                $("#consVehicleDetailsContent").html('<p class="text-danger mb-0">Failed to load vehicle.</p>');
                return;
            }

            const docsHtml = docs.length
                ? docs
                      .map(
                          (d) =>
                              `<li class="list-group-item d-flex justify-content-between align-items-center">
                                  <span><strong>${escapeHtml(d.document_type)}</strong> - ${escapeHtml(d.original_filename)}</span>
                                  <span class="text-muted small">${formatDate(d.uploaded_at)}</span>
                               </li>`
                      )
                      .join("")
                : '<li class="list-group-item text-muted">No documents uploaded yet.</li>';

            $("#consVehicleDetailsContent").html(`
                <div class="row g-2 mb-3 small">
                    <div class="col-md-6"><strong>Brand / Model:</strong> ${escapeHtml(v.brand)} ${escapeHtml(v.model)} ${escapeHtml(v.variant || "")}</div>
                    <div class="col-md-6"><strong>Reg. Number:</strong> <code>${escapeHtml(v.registration_number)}</code></div>
                    <div class="col-md-6"><strong>Year / Seats:</strong> ${v.manufacturing_year} / ${v.seating_capacity} Seats</div>
                    <div class="col-md-6"><strong>Status:</strong> ${renderStatusBadge(v.status)}</div>
                    <div class="col-md-6"><strong>Expected Price:</strong> ${formatCurrency(v.expected_price)}</div>
                    <div class="col-md-6"><strong>Driven:</strong> ${Number(v.kilometers_driven).toLocaleString("en-IN")} km (${v.ownership_count} owner)</div>
                    <div class="col-12"><strong>Description:</strong> ${escapeHtml(v.description || "-")}</div>
                </div>
                <h6 class="fw-bold text-primary-dark">Uploaded Documents</h6>
                <ul class="list-group list-group-flush border rounded">${docsHtml}</ul>
            `);
        } catch {
            $("#consVehicleDetailsContent").html('<p class="text-danger mb-0">Unable to reach server.</p>');
        }
    });

    loadVehicles();
});

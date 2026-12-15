$(document).ready(function () {
    const auth = requireRole(["CUSTOMER"]);
    if (!auth) return;

    let currentPage = 1;
    let totalPages = 1;

    async function loadMyInspections() {
        const params = new URLSearchParams({ page: String(currentPage), limit: "10" });
        const vehicleId = $("#filterMyInspVehicleId").val().trim();
        const status = $("#filterMyInspStatus").val();
        const vehicleStatus = $("#filterMyInspVehicleStatus").val();
        const inspDate = $("#filterMyInspDate").val();

        if (vehicleId) params.set("vehicle_id", vehicleId);
        if (status) params.set("status", status);
        if (vehicleStatus) params.set("vehicle_status", vehicleStatus);
        if (inspDate) params.set("inspection_date", inspDate);

        try {
            const res = await authFetch(
                `${API_ENDPOINTS.INSPECTIONS.MY_INSPECTIONS}?${params.toString()}`
            );
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                toastr.error(extractErrorMessage(data, "Failed to load inspections."));
                return;
            }
            totalPages = data.total_pages || 1;
            renderInspectionsTable(data.inspections || []);
            $("#myInspectionsPaginationInfo").text(
                `Page ${data.page} of ${Math.max(totalPages, 1)} (${data.total_inspections} inspections)`
            );
            $("#prevMyInspPage").prop("disabled", currentPage <= 1);
            $("#nextMyInspPage").prop("disabled", currentPage >= totalPages);
        } catch {
            toastr.error("Unable to fetch inspections.");
        }
    }

    function renderInspectionsTable(inspections) {
        const $tbody = $("#myInspectionsTableBody");
        if (!inspections.length) {
            $tbody.html(
                '<tr><td colspan="7" class="text-center text-muted py-4">No inspections found for your vehicles.</td></tr>'
            );
            return;
        }

        const rows = inspections
            .map((insp) => {
                const vehicleLabel = insp.vehicle
                    ? `${escapeHtml(insp.vehicle.brand)} ${escapeHtml(insp.vehicle.model)} (${escapeHtml(insp.vehicle.registration_number)})`
                    : `Vehicle #${insp.vehicle_id}`;
                const consultantLabel = insp.consultant
                    ? escapeHtml(insp.consultant.name)
                    : '<span class="text-muted">Not yet assigned</span>';

                return `
                <tr>
                    <td>#${insp.id}</td>
                    <td>${vehicleLabel}</td>
                    <td>${consultantLabel}</td>
                    <td>${formatCurrency(insp.estimated_market_value)}</td>
                    <td>${renderStatusBadge(insp.status)}</td>
                    <td>${formatDate(insp.inspection_date)}</td>
                    <td class="text-end">
                        <button type="button" class="btn btn-outline-primary btn-sm view-my-insp-btn" data-id="${insp.id}">
                            <i class="fa-solid fa-eye me-1"></i>View
                        </button>
                    </td>
                </tr>`;
            })
            .join("");

        $tbody.html(rows);
    }

    $("#myInspectionFilterForm").on("submit", function (e) {
        e.preventDefault();
        currentPage = 1;
        loadMyInspections();
    });

    $("#resetMyInspFilters").on("click", function () {
        $("#myInspectionFilterForm")[0].reset();
        currentPage = 1;
        loadMyInspections();
    });

    $("#prevMyInspPage").on("click", function () {
        if (currentPage > 1) {
            currentPage--;
            loadMyInspections();
        }
    });

    $("#nextMyInspPage").on("click", function () {
        if (currentPage < totalPages) {
            currentPage++;
            loadMyInspections();
        }
    });

    $(document).on("click", ".view-my-insp-btn", async function () {
        const inspId = $(this).data("id");
        $("#myInspectionDetailContent").html('<p class="text-muted mb-0">Loading...</p>');
        new bootstrap.Modal(document.getElementById("myInspectionDetailModal")).show();

        try {
            const res = await authFetch(API_ENDPOINTS.INSPECTIONS.BY_ID(inspId));
            const insp = await res.json().catch(() => null);
            if (!res.ok || !insp) {
                $("#myInspectionDetailContent").html(
                    '<p class="text-danger mb-0">Failed to load inspection report.</p>'
                );
                return;
            }

            const v = insp.vehicle || {};
            const docs = renderDocumentBadgesHtml(insp.documents || []);
            const imagesHtml = renderVehicleImagesGalleryHtml(v.images || []);

            $("#myInspectionDetailContent").html(`
                <div class="d-flex justify-content-between align-items-center mb-3">
                    <div>
                        <h6 class="fw-bold text-primary-dark mb-1">${escapeHtml(v.brand || "")} ${escapeHtml(v.model || "")} (${escapeHtml(v.registration_number || "")})</h6>
                        <span class="text-muted small">Inspection #${insp.id}</span>
                    </div>
                    <div>${renderStatusBadge(insp.status)}</div>
                </div>
                <div class="row g-2 small border-top pt-3">
                    <div class="col-md-6"><strong>Consultant:</strong> ${insp.consultant ? escapeHtml(insp.consultant.name) + " (" + escapeHtml(insp.consultant.phone) + ")" : "Unassigned"}</div>
                    <div class="col-md-6"><strong>Estimated Market Value:</strong> ${formatCurrency(insp.estimated_market_value)}</div>
                    <div class="col-md-6"><strong>Overall Condition:</strong> ${escapeHtml(insp.condition || "-")}</div>
                    <div class="col-md-6"><strong>Engine Condition:</strong> ${escapeHtml(insp.engine_condition || "-")}</div>
                    <div class="col-md-6"><strong>Exterior Condition:</strong> ${escapeHtml(insp.exterior_condition || "-")}</div>
                    <div class="col-md-6"><strong>Interior Condition:</strong> ${escapeHtml(insp.interior_condition || "-")}</div>
                    <div class="col-md-6"><strong>Accident History:</strong> ${insp.accident_history === null ? "-" : insp.accident_history ? "Yes" : "No"}</div>
                    <div class="col-md-6"><strong>Inspection Date:</strong> ${formatDate(insp.inspection_date)}</div>
                    <div class="col-12"><strong>Uploaded Documents:</strong> ${docs}</div>
                    <div class="col-12 mt-2"><strong>Consultant Notes:</strong><br>${escapeHtml(insp.inspection_notes || "-")}</div>
                </div>
                <hr class="my-3">
                <h6 class="fw-bold text-primary-dark mb-2">Vehicle Photos</h6>
                ${imagesHtml}
            `);
        } catch {
            $("#myInspectionDetailContent").html(
                '<p class="text-danger mb-0">Unable to reach server.</p>'
            );
        }
    });

    loadMyInspections();
});

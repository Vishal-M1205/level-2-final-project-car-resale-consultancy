$(document).ready(function () {
    const auth = requireRole(["ADMIN"]);
    if (!auth) return;

    let currentPage = 1;
    let totalPages = 1;
    let cachedInspections = [];

    async function loadInspections() {
        const params = new URLSearchParams({ page: String(currentPage), limit: "10" });
        const status = $("#filterInspectionStatus").val();
        const isClaimed = $("#filterInspectionClaimed").val();
        const consultantId = $("#filterInspectionConsultantId").val().trim();
        const vehicleStatus = $("#filterInspectionVehicleStatus").val();
        const inspDate = $("#filterInspectionDate").val();

        if (status) params.set("status", status);
        if (isClaimed !== "") params.set("is_claimed", isClaimed);
        if (consultantId) params.set("consultant_id", consultantId);
        if (vehicleStatus) params.set("vehicle_status", vehicleStatus);
        if (inspDate) params.set("inspection_date", inspDate);

        try {
            const res = await authFetch(`${API_ENDPOINTS.INSPECTIONS.LIST}?${params.toString()}`);
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                toastr.error(extractErrorMessage(data, "Failed to load inspections."));
                return;
            }
            cachedInspections = data.inspections || [];
            totalPages = data.total_pages || 1;
            renderInspectionsTable(cachedInspections);
            $("#inspectionsPaginationInfo").text(
                `Page ${data.page} of ${Math.max(totalPages, 1)} (${data.total_inspections} inspections)`
            );
            $("#prevInspectionsPage").prop("disabled", currentPage <= 1);
            $("#nextInspectionsPage").prop("disabled", currentPage >= totalPages);
        } catch {
            toastr.error("Unable to fetch inspections.");
        }
    }

    function renderInspectionsTable(inspections) {
        const $tbody = $("#inspectionsTableBody");
        if (!inspections.length) {
            $tbody.html('<tr><td colspan="7" class="text-center text-muted py-4">No inspections found.</td></tr>');
            return;
        }

        const rows = inspections
            .map((insp) => {
                const vehicleLabel = insp.vehicle
                    ? `${escapeHtml(insp.vehicle.brand)} ${escapeHtml(insp.vehicle.model)} (${escapeHtml(insp.vehicle.registration_number)})`
                    : `#${insp.vehicle_id}`;
                const consultantLabel = insp.consultant
                    ? escapeHtml(insp.consultant.name)
                    : '<span class="text-muted">Unassigned</span>';

                const isPending = insp.status === "PENDING";
                const unclaimBtn =
                    isPending && insp.consultant_id
                        ? `<button class="btn btn-outline-warning btn-sm unclaim-insp-btn" data-id="${insp.id}" title="Unclaim">
                               <i class="fa-solid fa-user-minus"></i>
                           </button>`
                        : "";
                const cancelBtn = isPending
                    ? `<button class="btn btn-outline-danger btn-sm cancel-insp-btn" data-id="${insp.id}" title="Cancel Inspection">
                           <i class="fa-solid fa-ban"></i>
                       </button>`
                    : "";
                const editBtn =
                    insp.status !== "CANCELLED"
                        ? `<button class="btn btn-outline-secondary btn-sm edit-insp-btn" data-id="${insp.id}" title="Submit/Edit Report">
                               <i class="fa-solid fa-pen"></i>
                           </button>`
                        : "";

                return `
                <tr>
                    <td>#${insp.id}</td>
                    <td>${vehicleLabel}</td>
                    <td>${consultantLabel}</td>
                    <td>${formatCurrency(insp.estimated_market_value)}</td>
                    <td>${renderStatusBadge(insp.status)}</td>
                    <td>${formatDate(insp.inspection_date)}</td>
                    <td class="text-end text-nowrap">
                        <button class="btn btn-outline-primary btn-sm view-insp-btn" data-id="${insp.id}" title="View Details">
                            <i class="fa-solid fa-eye"></i>
                        </button>
                        ${editBtn}
                        ${unclaimBtn}
                        ${cancelBtn}
                    </td>
                </tr>`;
            })
            .join("");

        $tbody.html(rows);
    }

    $("#inspectionFilterForm").on("submit", function (e) {
        e.preventDefault();
        currentPage = 1;
        loadInspections();
    });

    $("#resetInspectionFilters").on("click", function () {
        $("#inspectionFilterForm")[0].reset();
        currentPage = 1;
        loadInspections();
    });

    $("#prevInspectionsPage").on("click", function () {
        if (currentPage > 1) {
            currentPage--;
            loadInspections();
        }
    });

    $("#nextInspectionsPage").on("click", function () {
        if (currentPage < totalPages) {
            currentPage++;
            loadInspections();
        }
    });

    $(document).on("click", ".view-insp-btn", async function () {
        const inspId = $(this).data("id");
        $("#inspectionDetailsContent").html('<p class="text-muted mb-0">Loading...</p>');
        new bootstrap.Modal(document.getElementById("inspectionDetailsModal")).show();

        try {
            const res = await authFetch(API_ENDPOINTS.INSPECTIONS.BY_ID(inspId));
            const insp = await res.json().catch(() => null);
            if (!res.ok || !insp) {
                $("#inspectionDetailsContent").html('<p class="text-danger mb-0">Failed to load inspection.</p>');
                return;
            }
            const docs = (insp.documents || [])
                .map((d) => `<span class="badge text-bg-light border me-1">${escapeHtml(d.document_type)}</span>`)
                .join("") || "None";

            $("#inspectionDetailsContent").html(`
                <div class="row g-2 small">
                    <div class="col-md-6"><strong>Status:</strong> ${renderStatusBadge(insp.status)}</div>
                    <div class="col-md-6"><strong>Market Value:</strong> ${formatCurrency(insp.estimated_market_value)}</div>
                    <div class="col-md-6"><strong>Condition:</strong> ${escapeHtml(insp.condition || "-")}</div>
                    <div class="col-md-6"><strong>Engine:</strong> ${escapeHtml(insp.engine_condition || "-")}</div>
                    <div class="col-md-6"><strong>Exterior:</strong> ${escapeHtml(insp.exterior_condition || "-")}</div>
                    <div class="col-md-6"><strong>Interior:</strong> ${escapeHtml(insp.interior_condition || "-")}</div>
                    <div class="col-md-6"><strong>Accident History:</strong> ${insp.accident_history === null ? "-" : insp.accident_history ? "Yes" : "No"}</div>
                    <div class="col-md-6"><strong>Documents:</strong> ${docs}</div>
                    <div class="col-12"><strong>Notes:</strong> ${escapeHtml(insp.inspection_notes || "-")}</div>
                </div>
            `);
        } catch {
            $("#inspectionDetailsContent").html('<p class="text-danger mb-0">Unable to reach server.</p>');
        }
    });

    $(document).on("click", ".edit-insp-btn", function () {
        const inspId = Number($(this).data("id"));
        const insp = cachedInspections.find((i) => i.id === inspId);
        if (!insp) return;

        $("#editInspectionId").val(insp.id);
        $("#inspCondition").val(insp.condition || "good");
        $("#inspEngine").val(insp.engine_condition || "good");
        $("#inspExterior").val(insp.exterior_condition || "good");
        $("#inspInterior").val(insp.interior_condition || "good");
        $("#inspMarketValue").val(insp.estimated_market_value || "");
        $("#inspAccidentHistory").prop("checked", Boolean(insp.accident_history));
        $("#inspNotes").val(insp.inspection_notes || "");

        new bootstrap.Modal(document.getElementById("editInspectionModal")).show();
    });

    $("#editInspectionForm").validate({
        ...BOOTSTRAP_VALIDATION_CONFIG,
        rules: {
            estimated_market_value: { required: true, number: true, min: 1 },
        },
        submitHandler: function (form, event) {
            if (event) event.preventDefault();
            const inspId = $("#editInspectionId").val();
            const $btn = $("#editInspectionSubmitBtn");
            $btn.prop("disabled", true).text("Saving...");

            const payload = {
                condition: $("#inspCondition").val(),
                engine_condition: $("#inspEngine").val(),
                exterior_condition: $("#inspExterior").val(),
                interior_condition: $("#inspInterior").val(),
                accident_history: $("#inspAccidentHistory").is(":checked"),
                estimated_market_value: Number($("#inspMarketValue").val()),
                inspection_notes: $("#inspNotes").val().trim() || null,
            };

            (async () => {
                try {
                    const res = await authFetch(API_ENDPOINTS.INSPECTIONS.SUBMIT_OR_UPDATE(inspId), {
                        method: "PUT",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(payload),
                    });
                    const data = await res.json().catch(() => null);
                    if (!res.ok) {
                        toastr.error(extractErrorMessage(data, "Failed to save inspection report."));
                        return;
                    }
                    bootstrap.Modal.getInstance(document.getElementById("editInspectionModal"))?.hide();
                    toastr.success("Inspection report saved.");
                    loadInspections();
                } catch {
                    toastr.error("Unable to reach server.");
                } finally {
                    $btn.prop("disabled", false).text("Save Report");
                }
            })();
            return false;
        },
    });

    $(document).on("click", ".unclaim-insp-btn", async function () {
        const inspId = $(this).data("id");
        try {
            const res = await authFetch(API_ENDPOINTS.INSPECTIONS.UNCLAIM(inspId), {
                method: "POST",
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                toastr.error(extractErrorMessage(data, "Failed to unclaim inspection."));
                return;
            }
            toastr.success(data.message || "Inspection unclaimed.");
            loadInspections();
        } catch {
            toastr.error("Unable to reach server.");
        }
    });

    $(document).on("click", ".cancel-insp-btn", async function () {
        const inspId = $(this).data("id");
        const result = await Swal.fire({
            icon: "warning",
            title: `Cancel Inspection #${inspId}?`,
            text: "This will mark the inspection as CANCELLED and reject the vehicle.",
            showCancelButton: true,
            confirmButtonColor: "#dc2626",
            confirmButtonText: "Cancel Inspection",
        });
        if (!result.isConfirmed) return;

        try {
            const res = await authFetch(API_ENDPOINTS.INSPECTIONS.CANCEL(inspId), {
                method: "PATCH",
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                toastr.error(extractErrorMessage(data, "Failed to cancel inspection."));
                return;
            }
            toastr.success(data.message || "Inspection cancelled.");
            loadInspections();
        } catch {
            toastr.error("Unable to reach server.");
        }
    });

    loadInspections();
});

$(document).ready(function () {
    const auth = requireRole(["CONSULTANT"]);
    if (!auth) return;

    let currentPage = 1;
    let totalPages = 1;
    let cachedInspections = [];

    async function loadMyInspections() {
        const params = new URLSearchParams({
            mine: "true",
            page: String(currentPage),
            limit: "10",
        });
        const status = $("#filterMyInspStatus").val();
        const vehicleStatus = $("#filterMyInspVehicleStatus").val();
        const inspDate = $("#filterMyInspDate").val();

        if (status) params.set("status", status);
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
            $("#myInspPaginationInfo").text(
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
                '<tr><td colspan="7" class="text-center text-muted py-4">No inspections found.</td></tr>'
            );
            return;
        }

        const rows = inspections
            .map((insp) => {
                const v = insp.vehicle || {};
                const vehicleLabel = v.brand
                    ? `${escapeHtml(v.brand)} ${escapeHtml(v.model)} (${escapeHtml(v.registration_number)})`
                    : `Vehicle #${insp.vehicle_id}`;
                const vStatusBadge = v.status ? renderStatusBadge(v.status) : "-";

                const canEditReport =
                    insp.status === "PENDING" ||
                    (insp.status === "COMPLETED" && v.status === "submitted");
                const reportBtn = canEditReport
                    ? `<button type="button" class="btn btn-outline-primary btn-sm report-btn" data-id="${insp.id}" title="${insp.status === "PENDING" ? "Submit Report" : "Update Report"}">
                           <i class="fa-solid fa-file-pen"></i>
                       </button>`
                    : "";

                const photosBtn =
                    v.status === "submitted" && insp.status !== "CANCELLED"
                        ? `<button type="button" class="btn btn-outline-info btn-sm photos-btn" data-id="${insp.id}" data-vehicle-id="${insp.vehicle_id}" title="Upload / Manage Photos">
                               <i class="fa-solid fa-camera"></i>
                           </button>`
                        : "";

                const unclaimBtn =
                    insp.status === "PENDING"
                        ? `<button type="button" class="btn btn-outline-warning btn-sm unclaim-btn" data-id="${insp.id}" title="Unclaim">
                               <i class="fa-solid fa-user-minus"></i>
                           </button>`
                        : "";

                return `
                <tr>
                    <td>#${insp.id}</td>
                    <td>${vehicleLabel}</td>
                    <td>${vStatusBadge}</td>
                    <td>${formatCurrency(insp.estimated_market_value)}</td>
                    <td>${renderStatusBadge(insp.status)}</td>
                    <td>${formatDate(insp.inspection_date)}</td>
                    <td class="text-end text-nowrap">
                        <button type="button" class="btn btn-outline-secondary btn-sm view-insp-btn" data-id="${insp.id}" title="View Details & Docs">
                            <i class="fa-solid fa-eye"></i>
                        </button>
                        ${reportBtn}
                        ${photosBtn}
                        ${unclaimBtn}
                    </td>
                </tr>`;
            })
            .join("");

        $tbody.html(rows);
    }

    $("#myInspFilterForm").on("submit", function (e) {
        e.preventDefault();
        currentPage = 1;
        loadMyInspections();
    });

    $("#resetMyInspFilters").on("click", function () {
        $("#myInspFilterForm")[0].reset();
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

    $(document).on("click", ".view-insp-btn", async function () {
        const inspId = $(this).data("id");
        $("#myInspDetailsContent").html('<p class="text-muted mb-0">Loading...</p>');
        new bootstrap.Modal(document.getElementById("myInspDetailsModal")).show();

        try {
            const res = await authFetch(API_ENDPOINTS.INSPECTIONS.BY_ID(inspId));
            const insp = await res.json().catch(() => null);
            if (!res.ok || !insp) {
                $("#myInspDetailsContent").html('<p class="text-danger mb-0">Failed to load details.</p>');
                return;
            }
            const v = insp.vehicle || {};
            const docs = renderDocumentBadgesHtml(insp.documents || []);

            $("#myInspDetailsContent").html(`
                <div class="row g-2 small">
                    <div class="col-md-6"><strong>Vehicle:</strong> ${escapeHtml(v.brand || "")} ${escapeHtml(v.model || "")} (${escapeHtml(v.registration_number || "")})</div>
                    <div class="col-md-6"><strong>Status:</strong> ${renderStatusBadge(insp.status)}</div>
                    <div class="col-md-6"><strong>Market Value:</strong> ${formatCurrency(insp.estimated_market_value)}</div>
                    <div class="col-md-6"><strong>Overall Condition:</strong> ${escapeHtml(insp.condition || "-")}</div>
                    <div class="col-md-6"><strong>Engine:</strong> ${escapeHtml(insp.engine_condition || "-")}</div>
                    <div class="col-md-6"><strong>Exterior:</strong> ${escapeHtml(insp.exterior_condition || "-")}</div>
                    <div class="col-md-6"><strong>Interior:</strong> ${escapeHtml(insp.interior_condition || "-")}</div>
                    <div class="col-md-6"><strong>Accident History:</strong> ${insp.accident_history === null ? "-" : insp.accident_history ? "Yes" : "No"}</div>
                    <div class="col-12"><strong>Uploaded Documents:</strong> ${docs}</div>
                    <div class="col-12"><strong>Notes:</strong> ${escapeHtml(insp.inspection_notes || "-")}</div>
                </div>
            `);
        } catch {
            $("#myInspDetailsContent").html('<p class="text-danger mb-0">Unable to reach server.</p>');
        }
    });

    $(document).on("click", ".report-btn", function () {
        const inspId = Number($(this).data("id"));
        const insp = cachedInspections.find((i) => i.id === inspId);
        if (!insp) return;

        $("#reportInspectionId").val(insp.id);
        $("#repCondition").val(insp.condition || "good");
        $("#repEngine").val(insp.engine_condition || "good");
        $("#repExterior").val(insp.exterior_condition || "good");
        $("#repInterior").val(insp.interior_condition || "good");
        $("#repMarketValue").val(insp.estimated_market_value || "");
        $("#repAccidentHistory").prop("checked", Boolean(insp.accident_history));
        $("#repNotes").val(insp.inspection_notes || "");

        new bootstrap.Modal(document.getElementById("submitReportModal")).show();
    });

    const reportValidator = $("#submitReportForm").validate({
        ...BOOTSTRAP_VALIDATION_CONFIG,
        rules: {
            estimated_market_value: { required: true, number: true, min: 1 },
        },
        submitHandler: function (form, event) {
            if (event) event.preventDefault();
            const inspId = $("#reportInspectionId").val();
            const $btn = $("#submitReportBtn");
            $btn.prop("disabled", true).text("Saving...");

            const payload = {
                condition: $("#repCondition").val(),
                engine_condition: $("#repEngine").val(),
                exterior_condition: $("#repExterior").val(),
                interior_condition: $("#repInterior").val(),
                accident_history: $("#repAccidentHistory").is(":checked"),
                estimated_market_value: Number($("#repMarketValue").val()),
                inspection_notes: $("#repNotes").val().trim() || null,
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
                    bootstrap.Modal.getInstance(
                        document.getElementById("submitReportModal")
                    )?.hide();
                    toastr.success("Inspection report saved.");
                    loadMyInspections();
                } catch {
                    toastr.error("Unable to reach server.");
                } finally {
                    $btn.prop("disabled", false).text("Save Report");
                }
            })();
            return false;
        },
    });

    $("#submitReportModal").on("hidden.bs.modal", function () {
        reportValidator.resetForm();
        $("#submitReportForm").find(".is-invalid").removeClass("is-invalid");
    });

    $(document).on("click", ".unclaim-btn", async function () {
        const inspId = $(this).data("id");
        const result = await Swal.fire({
            icon: "warning",
            title: `Unclaim Inspection #${inspId}?`,
            text: "This task will return to the unassigned inspection queue.",
            showCancelButton: true,
            confirmButtonColor: "#d97706",
            confirmButtonText: "Yes, Unclaim",
        });
        if (!result.isConfirmed) return;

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
            loadMyInspections();
        } catch {
            toastr.error("Unable to reach server.");
        }
    });

    async function loadInspectionPhotos(inspectionId, vehicleId) {
        const $gallery = $("#inspImagesGallery");
        $gallery.html('<div class="col-12 text-muted small">Loading photos...</div>');
        try {
            const res = await authFetch(API_ENDPOINTS.VEHICLES.IMAGES(vehicleId));
            const images = await res.json().catch(() => []);
            if (!res.ok) {
                $gallery.html('<div class="col-12 text-danger small">Failed to load photos.</div>');
                return;
            }
            if (!images.length) {
                $gallery.html('<div class="col-12 text-muted small">No photos uploaded yet.</div>');
                return;
            }
            $gallery.html(
                images
                    .map(
                        (img) => `
                    <div class="col-6 col-md-4">
                        <div class="border rounded p-2 bg-white h-100 d-flex flex-column justify-content-between">
                            <img src="${API_BASE_URL}${escapeHtml(img.image_url)}" alt="${escapeHtml(img.original_filename)}"
                                class="img-fluid rounded mb-2" style="height: 130px; width: 100%; object-fit: cover;">
                            <div class="d-flex justify-content-between align-items-center gap-1">
                                <span class="small text-truncate text-muted">${escapeHtml(img.original_filename)}</span>
                                <button type="button" class="btn btn-outline-danger btn-sm delete-insp-img-btn"
                                    data-insp-id="${inspectionId}" data-img-id="${img.id}" data-vehicle-id="${vehicleId}">
                                    <i class="fa-solid fa-trash"></i>
                                </button>
                            </div>
                        </div>
                    </div>`
                    )
                    .join("")
            );
        } catch {
            $gallery.html('<div class="col-12 text-danger small">Unable to reach server.</div>');
        }
    }

    $(document).on("click", ".photos-btn", function () {
        const inspId = $(this).data("id");
        const vehicleId = $(this).data("vehicle-id");
        $("#imagesInspectionId").val(inspId);
        $("#imagesVehicleId").val(vehicleId);
        $("#uploadInspImagesForm")[0].reset();
        new bootstrap.Modal(document.getElementById("inspectionImagesModal")).show();
        loadInspectionPhotos(inspId, vehicleId);
    });

    $("#uploadInspImagesForm").on("submit", function (e) {
        e.preventDefault();
        const inspId = $("#imagesInspectionId").val();
        const vehicleId = $("#imagesVehicleId").val();
        const files = document.getElementById("inspImagesInput").files;
        if (!files || !files.length) {
            toastr.error("Please select at least one image.");
            return;
        }
        const formData = new FormData();
        for (const f of files) {
            formData.append("files", f);
        }
        const $btn = $("#uploadInspImagesBtn");
        $btn.prop("disabled", true).text("Uploading...");

        (async () => {
            try {
                const res = await authFetch(API_ENDPOINTS.INSPECTIONS.IMAGES(inspId), {
                    method: "POST",
                    body: formData,
                });
                const data = await res.json().catch(() => null);
                if (!res.ok) {
                    toastr.error(extractErrorMessage(data, "Failed to upload images."));
                    return;
                }
                document.getElementById("inspImagesInput").value = "";
                toastr.success("Photos uploaded.");
                loadInspectionPhotos(inspId, vehicleId);
            } catch {
                toastr.error("Unable to reach server.");
            } finally {
                $btn.prop("disabled", false).html('<i class="fa-solid fa-upload me-1"></i>Upload');
            }
        })();
    });

    $(document).on("click", ".delete-insp-img-btn", async function () {
        const inspId = $(this).data("insp-id");
        const imgId = $(this).data("img-id");
        const vehicleId = $(this).data("vehicle-id");
        try {
            const res = await authFetch(API_ENDPOINTS.INSPECTIONS.DELETE_IMAGE(inspId, imgId), {
                method: "DELETE",
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                toastr.error(extractErrorMessage(data, "Failed to delete photo."));
                return;
            }
            toastr.success("Photo deleted.");
            loadInspectionPhotos(inspId, vehicleId);
        } catch {
            toastr.error("Unable to reach server.");
        }
    });

    loadMyInspections();
});

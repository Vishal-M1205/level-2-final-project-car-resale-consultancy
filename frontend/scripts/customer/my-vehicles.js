$(document).ready(function () {
    const auth = requireRole(["CUSTOMER"]);
    if (!auth) return;

    let currentPage = 1;
    let totalPages = 1;
    let cachedVehicles = [];

    if ($.validator) {
        $.validator.addMethod(
            "regNumber10",
            function (value, element) {
                const cleaned = value.replace(/[\s-]/g, "").toUpperCase();
                return this.optional(element) || /^[A-Z0-9]{10}$/.test(cleaned);
            },
            "Registration number must be 10 alphanumeric characters (e.g. TN38AB1234)."
        );
    }

    async function loadMyVehicles() {
        const params = new URLSearchParams({ page: String(currentPage), limit: "10" });
        const status = $("#filterMyVehicleStatus").val();
        const brand = $("#filterMyVehicleBrand").val().trim();
        const fuel = $("#filterMyVehicleFuel").val();
        const transmission = $("#filterMyVehicleTransmission").val();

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
            cachedVehicles = data.vehicles || [];
            totalPages = data.total_pages || 1;
            renderVehiclesTable(cachedVehicles);
            $("#myVehiclesPaginationInfo").text(
                `Page ${data.page} of ${Math.max(totalPages, 1)} (${data.total_vehicles} vehicles)`
            );
            $("#prevMyVehiclesPage").prop("disabled", currentPage <= 1);
            $("#nextMyVehiclesPage").prop("disabled", currentPage >= totalPages);
        } catch {
            toastr.error("Unable to fetch vehicles.");
        }
    }

    function renderVehiclesTable(vehicles) {
        const $tbody = $("#myVehiclesTableBody");
        if (!vehicles.length) {
            $tbody.html(
                '<tr><td colspan="8" class="text-center text-muted py-4">No vehicles found. Click "Submit Vehicle" to add one.</td></tr>'
            );
            return;
        }

        const rows = vehicles
            .map((v) => {
                const editBtn =
                    v.status === "submitted"
                        ? `<button class="btn btn-outline-primary btn-sm edit-my-vehicle-btn" data-id="${v.id}" title="Edit Details">
                               <i class="fa-solid fa-pen"></i>
                           </button>`
                        : "";
                const deleteBtn =
                    v.status === "submitted" || v.status === "rejected"
                        ? `<button class="btn btn-outline-danger btn-sm delete-my-vehicle-btn" data-id="${v.id}" title="Deactivate">
                               <i class="fa-solid fa-trash"></i>
                           </button>`
                        : "";

                return `
                <tr>
                    <td>#${v.id}</td>
                    <td>${escapeHtml(v.brand)} ${escapeHtml(v.model)} ${escapeHtml(v.variant || "")}</td>
                    <td><code>${escapeHtml(v.registration_number)}</code></td>
                    <td>${v.manufacturing_year}</td>
                    <td>${escapeHtml(v.fuel_type)} / ${escapeHtml(v.transmission)}</td>
                    <td>${formatCurrency(v.expected_price)}</td>
                    <td>${renderStatusBadge(v.status)}</td>
                    <td class="text-end text-nowrap">
                        <button class="btn btn-outline-secondary btn-sm docs-my-vehicle-btn" data-id="${v.id}" data-status="${v.status}" title="Documents">
                            <i class="fa-solid fa-file-pdf"></i>
                        </button>
                        ${editBtn}
                        ${deleteBtn}
                    </td>
                </tr>`;
            })
            .join("");

        $tbody.html(rows);
    }

    $("#myVehicleFilterForm").on("submit", function (e) {
        e.preventDefault();
        currentPage = 1;
        loadMyVehicles();
    });

    $("#resetMyVehicleFilters").on("click", function () {
        $("#myVehicleFilterForm")[0].reset();
        currentPage = 1;
        loadMyVehicles();
    });

    $("#prevMyVehiclesPage").on("click", function () {
        if (currentPage > 1) {
            currentPage--;
            loadMyVehicles();
        }
    });

    $("#nextMyVehiclesPage").on("click", function () {
        if (currentPage < totalPages) {
            currentPage++;
            loadMyVehicles();
        }
    });

    const maxYear = new Date().getFullYear() + 1;
    const vehicleRules = {
        brand: { required: true, minlength: 2, maxlength: 50 },
        model: { required: true, minlength: 1, maxlength: 50 },
        variant: { maxlength: 50 },
        registration_number: { required: true, regNumber10: true },
        manufacturing_year: { required: true, digits: true, min: 1980, max: maxYear },
        fuel_type: { required: true },
        transmission: { required: true },
        kilometers_driven: { required: true, digits: true, min: 0 },
        ownership_count: { required: true, digits: true, min: 1, max: 10 },
        expected_price: { required: true, number: true, min: 1 },
        seating_capacity: { required: true, digits: true, min: 1, max: 20 },
        description: { maxlength: 1000 },
    };

    const submitValidator = $("#submitVehicleForm").validate({
        ...BOOTSTRAP_VALIDATION_CONFIG,
        rules: vehicleRules,
        submitHandler: function (form, event) {
            if (event) event.preventDefault();
            const $btn = $("#submitVehicleBtn");
            $btn.prop("disabled", true).text("Submitting...");

            const $f = $(form);
            const variantVal = $f.find("[name='variant']").val().trim();
            const descVal = $f.find("[name='description']").val().trim();
            const payload = {
                brand: $f.find("[name='brand']").val().trim(),
                model: $f.find("[name='model']").val().trim(),
                variant: variantVal || null,
                registration_number: $f.find("[name='registration_number']").val().trim(),
                manufacturing_year: Number($f.find("[name='manufacturing_year']").val()),
                fuel_type: $f.find("[name='fuel_type']").val(),
                transmission: $f.find("[name='transmission']").val(),
                kilometers_driven: Number($f.find("[name='kilometers_driven']").val()),
                ownership_count: Number($f.find("[name='ownership_count']").val()),
                expected_price: Number($f.find("[name='expected_price']").val()),
                seating_capacity: Number($f.find("[name='seating_capacity']").val()),
                description: descVal || null,
            };

            (async () => {
                try {
                    const res = await authFetch(API_ENDPOINTS.VEHICLES.CREATE, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(payload),
                    });
                    const data = await res.json().catch(() => null);
                    if (!res.ok) {
                        toastr.error(extractErrorMessage(data, "Failed to submit vehicle."));
                        return;
                    }
                    bootstrap.Modal.getInstance(
                        document.getElementById("submitVehicleModal")
                    )?.hide();
                    form.reset();
                    toastr.success("Vehicle submitted! Upload RC, Insurance & PUC next.");
                    loadMyVehicles();
                } catch {
                    toastr.error("Unable to reach server.");
                } finally {
                    $btn.prop("disabled", false).text("Submit Vehicle");
                }
            })();
            return false;
        },
    });

    $("#submitVehicleModal").on("hidden.bs.modal", function () {
        submitValidator.resetForm();
        $("#submitVehicleForm").find(".is-invalid").removeClass("is-invalid");
    });

    // Edit Vehicle
    $(document).on("click", ".edit-my-vehicle-btn", function () {
        const vehicleId = Number($(this).data("id"));
        const v = cachedVehicles.find((item) => item.id === vehicleId);
        if (!v) return;

        $("#editVehicleId").val(v.id);
        $("#editVBrand").val(v.brand);
        $("#editVModel").val(v.model);
        $("#editVVariant").val(v.variant || "");
        $("#editVRegNo").val(v.registration_number);
        $("#editVYear").val(v.manufacturing_year);
        $("#editVFuel").val(v.fuel_type);
        $("#editVTransmission").val(v.transmission);
        $("#editVKm").val(v.kilometers_driven);
        $("#editVOwners").val(v.ownership_count);
        $("#editVPrice").val(v.expected_price);
        $("#editVSeats").val(v.seating_capacity);
        $("#editVDesc").val(v.description || "");

        new bootstrap.Modal(document.getElementById("editVehicleModal")).show();
    });

    const editValidator = $("#editVehicleForm").validate({
        ...BOOTSTRAP_VALIDATION_CONFIG,
        rules: vehicleRules,
        submitHandler: function (form, event) {
            if (event) event.preventDefault();
            const vehicleId = $("#editVehicleId").val();
            const $btn = $("#editVehicleSubmitBtn");
            $btn.prop("disabled", true).text("Saving...");

            const payload = {
                brand: $("#editVBrand").val().trim(),
                model: $("#editVModel").val().trim(),
                variant: $("#editVVariant").val().trim() || null,
                registration_number: $("#editVRegNo").val().trim(),
                manufacturing_year: Number($("#editVYear").val()),
                fuel_type: $("#editVFuel").val(),
                transmission: $("#editVTransmission").val(),
                kilometers_driven: Number($("#editVKm").val()),
                ownership_count: Number($("#editVOwners").val()),
                expected_price: Number($("#editVPrice").val()),
                seating_capacity: Number($("#editVSeats").val()),
                description: $("#editVDesc").val().trim() || null,
            };

            (async () => {
                try {
                    const res = await authFetch(API_ENDPOINTS.VEHICLES.UPDATE(vehicleId), {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(payload),
                    });
                    const data = await res.json().catch(() => null);
                    if (!res.ok) {
                        toastr.error(extractErrorMessage(data, "Failed to update vehicle."));
                        return;
                    }
                    bootstrap.Modal.getInstance(
                        document.getElementById("editVehicleModal")
                    )?.hide();
                    toastr.success("Vehicle details updated.");
                    loadMyVehicles();
                } catch {
                    toastr.error("Unable to reach server.");
                } finally {
                    $btn.prop("disabled", false).text("Save Changes");
                }
            })();
            return false;
        },
    });

    $("#editVehicleModal").on("hidden.bs.modal", function () {
        editValidator.resetForm();
        $("#editVehicleForm").find(".is-invalid").removeClass("is-invalid");
    });

    // Documents Management
    async function loadVehicleDocuments(vehicleId, vehicleStatus) {
        $("#vehicleDocsList").html('<li class="list-group-item text-muted">Loading...</li>');
        const canUpload = vehicleStatus === "submitted" || vehicleStatus === "rejected";
        $("#uploadDocForm").toggleClass("d-none", !canUpload);

        try {
            const res = await authFetch(API_ENDPOINTS.VEHICLES.DOCUMENTS(vehicleId));
            const docs = await res.json().catch(() => []);
            if (!res.ok) {
                $("#vehicleDocsList").html('<li class="list-group-item text-danger">Failed to load documents.</li>');
                return;
            }

            const uploadedTypes = docs.map((d) => d.document_type);
            const missing = ["RC", "INSURANCE", "PUC"].filter((t) => !uploadedTypes.includes(t));
            if (missing.length) {
                $("#docsMissingBanner").html(
                    `<div class="alert alert-warning py-2 small mb-0">Missing mandatory documents: <strong>${missing.join(", ")}</strong></div>`
                );
            } else {
                $("#docsMissingBanner").html(
                    '<div class="alert alert-success py-2 small mb-0">All mandatory documents (RC, INSURANCE, PUC) uploaded.</div>'
                );
            }

            if (!docs.length) {
                $("#vehicleDocsList").html('<li class="list-group-item text-muted">No documents uploaded yet.</li>');
                return;
            }

            const items = docs
                .map((d) => {
                    const delBtn =
                        vehicleStatus === "submitted"
                            ? `<button type="button" class="btn btn-outline-danger btn-sm delete-doc-btn" data-type="${escapeHtml(d.document_type)}">
                                   <i class="fa-solid fa-trash"></i>
                               </button>`
                            : "";
                    return `
                    <li class="list-group-item d-flex justify-content-between align-items-center">
                        <div>
                            <strong class="text-primary-dark">${escapeHtml(d.document_type)}</strong>
                            <span class="text-muted small ms-2">${escapeHtml(d.original_filename)}</span>
                        </div>
                        <div class="d-flex align-items-center gap-2">
                            <span class="text-muted small">${formatDate(d.uploaded_at)}</span>
                            ${delBtn}
                        </div>
                    </li>`;
                })
                .join("");

            $("#vehicleDocsList").html(items);
        } catch {
            $("#vehicleDocsList").html('<li class="list-group-item text-danger">Unable to reach server.</li>');
        }
    }

    $(document).on("click", ".docs-my-vehicle-btn", function () {
        const vehicleId = $(this).data("id");
        const status = $(this).data("status");
        $("#docsVehicleId").val(vehicleId);
        $("#docsVehicleStatus").val(status);
        $("#uploadDocForm")[0].reset();
        new bootstrap.Modal(document.getElementById("vehicleDocsModal")).show();
        loadVehicleDocuments(vehicleId, status);
    });

    $("#uploadDocForm").on("submit", function (e) {
        e.preventDefault();
        const vehicleId = $("#docsVehicleId").val();
        const vehicleStatus = $("#docsVehicleStatus").val();
        const docType = $("#docTypeSelect").val();
        const fileInput = document.getElementById("docFileInput");
        const file = fileInput.files[0];

        if (!file) {
            toastr.error("Please select a PDF file.");
            return;
        }
        if (!file.name.toLowerCase().endsWith(".pdf")) {
            toastr.error("Only PDF files are allowed.");
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            toastr.error("File size must not exceed 5MB.");
            return;
        }

        const formData = new FormData();
        formData.append("document_type", docType);
        formData.append("file", file);

        const $btn = $("#uploadDocBtn");
        $btn.prop("disabled", true).text("Uploading...");

        (async () => {
            try {
                const res = await authFetch(API_ENDPOINTS.VEHICLES.DOCUMENTS(vehicleId), {
                    method: "POST",
                    body: formData,
                });
                const data = await res.json().catch(() => null);
                if (!res.ok) {
                    toastr.error(extractErrorMessage(data, "Upload failed."));
                    return;
                }
                toastr.success(`${docType} uploaded successfully.`);
                fileInput.value = "";
                loadVehicleDocuments(vehicleId, vehicleStatus);
            } catch {
                toastr.error("Unable to reach server.");
            } finally {
                $btn.prop("disabled", false).html('<i class="fa-solid fa-upload me-1"></i>Upload');
            }
        })();
    });

    $(document).on("click", ".delete-doc-btn", async function () {
        const vehicleId = $("#docsVehicleId").val();
        const vehicleStatus = $("#docsVehicleStatus").val();
        const docType = $(this).data("type");

        const result = await Swal.fire({
            icon: "warning",
            title: `Delete ${docType} document?`,
            showCancelButton: true,
            confirmButtonColor: "#dc2626",
            confirmButtonText: "Delete",
        });
        if (!result.isConfirmed) return;

        try {
            const res = await authFetch(API_ENDPOINTS.VEHICLES.DELETE_DOCUMENT(vehicleId, docType), {
                method: "DELETE",
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                toastr.error(extractErrorMessage(data, "Failed to delete document."));
                return;
            }
            toastr.success(data.message || "Document deleted.");
            loadVehicleDocuments(vehicleId, vehicleStatus);
        } catch {
            toastr.error("Unable to reach server.");
        }
    });

    // Soft Delete Vehicle
    $(document).on("click", ".delete-my-vehicle-btn", async function () {
        const vehicleId = $(this).data("id");
        const result = await Swal.fire({
            icon: "warning",
            title: `Deactivate Vehicle #${vehicleId}?`,
            text: "You can only delete vehicles in submitted or rejected status.",
            showCancelButton: true,
            confirmButtonColor: "#dc2626",
            confirmButtonText: "Deactivate",
        });
        if (!result.isConfirmed) return;

        try {
            const res = await authFetch(API_ENDPOINTS.VEHICLES.DELETE(vehicleId), {
                method: "DELETE",
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                toastr.error(extractErrorMessage(data, "Failed to deactivate vehicle."));
                return;
            }
            toastr.success(data.message || "Vehicle deactivated.");
            loadMyVehicles();
        } catch {
            toastr.error("Unable to reach server.");
        }
    });

    loadMyVehicles();
});

$(document).ready(function () {
    const auth = requireRole(["ADMIN"]);
    if (!auth) return;

    let currentPage = 1;
    let totalPages = 1;

    async function loadVehicles() {
        const params = new URLSearchParams({ page: String(currentPage), limit: "10" });
        const status = $("#filterVehicleStatus").val();
        const search = $("#filterVehicleSearch").val().trim();
        const fuel = $("#filterVehicleFuel").val();
        const transmission = $("#filterVehicleTransmission").val();
        const sellerId = $("#filterVehicleSellerId").val().trim();

        if (status) params.set("status", status);
        if (search) params.set("search", search);
        if (fuel) params.set("fuel_type", fuel);
        if (transmission) params.set("transmission", transmission);
        if (sellerId) params.set("seller_id", sellerId);

        try {
            const res = await authFetch(`${API_ENDPOINTS.VEHICLES.LIST}?${params.toString()}`);
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                toastr.error(extractErrorMessage(data, "Failed to load vehicles."));
                return;
            }
            totalPages = data.total_pages || 1;
            renderVehiclesTable(data.vehicles || []);
            $("#vehiclesPaginationInfo").text(
                `Page ${data.page} of ${Math.max(totalPages, 1)} (${data.total_vehicles} vehicles)`
            );
            $("#prevVehiclesPage").prop("disabled", currentPage <= 1);
            $("#nextVehiclesPage").prop("disabled", currentPage >= totalPages);
        } catch {
            toastr.error("Unable to fetch vehicles.");
        }
    }

    function renderVehiclesTable(vehicles) {
        const $tbody = $("#vehiclesTableBody");
        if (!vehicles.length) {
            $tbody.html('<tr><td colspan="9" class="text-center text-muted py-4">No vehicles found.</td></tr>');
            return;
        }

        const rows = vehicles
            .map((v) => {
                const canDecide = v.status === "submitted" || v.status === "rejected";
                const decisionBtn = canDecide
                    ? `<button class="btn btn-outline-success btn-sm decision-btn" data-id="${v.id}" data-status="${v.status}" title="Decision">
                           <i class="fa-solid fa-gavel"></i>
                       </button>`
                    : "";
                const deleteBtn =
                    v.status !== "sold" && v.status !== "deactivated"
                        ? `<button class="btn btn-outline-danger btn-sm delete-vehicle-btn" data-id="${v.id}" title="Deactivate">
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
                    <td>${formatDate(v.created_at)}</td>
                    <td class="text-end text-nowrap">
                        <button class="btn btn-outline-primary btn-sm view-vehicle-btn" data-id="${v.id}" title="View Details & Docs">
                            <i class="fa-solid fa-eye"></i>
                        </button>
                        ${decisionBtn}
                        ${deleteBtn}
                    </td>
                </tr>`;
            })
            .join("");

        $tbody.html(rows);
    }

    $("#vehicleFilterForm").on("submit", function (e) {
        e.preventDefault();
        currentPage = 1;
        loadVehicles();
    });

    $("#resetVehicleFilters").on("click", function () {
        $("#vehicleFilterForm")[0].reset();
        currentPage = 1;
        loadVehicles();
    });

    $("#prevVehiclesPage").on("click", function () {
        if (currentPage > 1) {
            currentPage--;
            loadVehicles();
        }
    });

    $("#nextVehiclesPage").on("click", function () {
        if (currentPage < totalPages) {
            currentPage++;
            loadVehicles();
        }
    });

    // View Details & Documents
    $(document).on("click", ".view-vehicle-btn", async function () {
        const vehicleId = $(this).data("id");
        $("#vehicleDetailsContent").html('<p class="text-muted mb-0">Loading...</p>');
        const modal = new bootstrap.Modal(document.getElementById("vehicleDetailsModal"));
        modal.show();

        try {
            const [vRes, dRes, inspRes] = await Promise.all([
                authFetch(API_ENDPOINTS.VEHICLES.BY_ID(vehicleId)),
                authFetch(API_ENDPOINTS.VEHICLES.DOCUMENTS(vehicleId)),
                authFetch(
                    `${API_ENDPOINTS.INSPECTIONS.LIST}?vehicle_id=${vehicleId}&status=COMPLETED&limit=1`
                ),
            ]);
            const v = await vRes.json().catch(() => null);
            const docs = dRes.ok ? await dRes.json() : [];
            const inspData = inspRes.ok ? await inspRes.json().catch(() => null) : null;
            const completedInsp =
                inspData && Array.isArray(inspData.inspections) && inspData.inspections.length > 0
                    ? inspData.inspections[0]
                    : null;

            if (!vRes.ok || !v) {
                $("#vehicleDetailsContent").html('<p class="text-danger mb-0">Failed to load vehicle.</p>');
                return;
            }

            const docsHtml = renderDocumentListHtml(docs);

            const inspectionHtml = completedInsp
                ? `
                <h6 class="fw-bold text-primary-dark mt-3">Inspection Details</h6>
                <div class="row g-2 small border rounded p-3 bg-light">
                    <div class="col-md-6"><strong>Consultant:</strong> ${completedInsp.consultant ? escapeHtml(completedInsp.consultant.name) : "-"}</div>
                    <div class="col-md-6"><strong>Estimated Market Value:</strong> ${formatCurrency(completedInsp.estimated_market_value)}</div>
                    <div class="col-md-6"><strong>Overall Condition:</strong> ${escapeHtml(completedInsp.condition || "-")}</div>
                    <div class="col-md-6"><strong>Engine Condition:</strong> ${escapeHtml(completedInsp.engine_condition || "-")}</div>
                    <div class="col-md-6"><strong>Exterior Condition:</strong> ${escapeHtml(completedInsp.exterior_condition || "-")}</div>
                    <div class="col-md-6"><strong>Interior Condition:</strong> ${escapeHtml(completedInsp.interior_condition || "-")}</div>
                    <div class="col-md-6"><strong>Accident History:</strong> ${completedInsp.accident_history === null ? "-" : completedInsp.accident_history ? "Yes" : "No"}</div>
                    <div class="col-md-6"><strong>Inspection Date:</strong> ${formatDate(completedInsp.inspection_date)}</div>
                    <div class="col-12"><strong>Notes:</strong> ${escapeHtml(completedInsp.inspection_notes || "-")}</div>
                </div>`
                : "";

            const imagesHtml =
                v.images && v.images.length
                    ? `<h6 class="fw-bold text-primary-dark mt-3">Car Photos</h6>
                       <div class="row g-2 mb-3">
                           ${v.images
                               .map(
                                   (img) =>
                                       `<div class="col-6 col-md-4">
                                            <img src="${API_BASE_URL}${escapeHtml(img.image_url)}" alt="${escapeHtml(img.original_filename)}"
                                                class="img-fluid rounded border" style="height: 110px; width: 100%; object-fit: cover;">
                                        </div>`
                               )
                               .join("")}
                       </div>`
                    : "";

            $("#vehicleDetailsContent").html(`
                ${imagesHtml}
                <div class="row g-2 mb-3 small">
                    <div class="col-md-6"><strong>Brand / Model:</strong> ${escapeHtml(v.brand)} ${escapeHtml(v.model)}</div>
                    <div class="col-md-6"><strong>Reg. Number:</strong> ${escapeHtml(v.registration_number)}</div>
                    <div class="col-md-6"><strong>Seller ID:</strong> #${v.seller_id}</div>
                    <div class="col-md-6"><strong>Status:</strong> ${renderStatusBadge(v.status)}</div>
                    <div class="col-md-6"><strong>Expected Price:</strong> ${formatCurrency(v.expected_price)}</div>
                    <div class="col-md-6"><strong>Driven:</strong> ${v.kilometers_driven} km (${v.ownership_count} owner)</div>
                    <div class="col-12"><strong>Description:</strong> ${escapeHtml(v.description || "-")}</div>
                </div>
                <h6 class="fw-bold text-primary-dark">Uploaded Documents</h6>
                <ul class="list-group list-group-flush border rounded">${docsHtml}</ul>
                ${inspectionHtml}
            `);
        } catch {
            $("#vehicleDetailsContent").html('<p class="text-danger mb-0">Unable to reach server.</p>');
        }
    });

    // Open Decision Modal
    $(document).on("click", ".decision-btn", function () {
        const vehicleId = $(this).data("id");
        const status = $(this).data("status");
        $("#decisionVehicleId").val(vehicleId);
        $("#decisionReason").val("");

        if (status === "rejected") {
            $("#decisionAction").val("RESUBMIT");
        } else {
            $("#decisionAction").val("APPROVED");
        }
        new bootstrap.Modal(document.getElementById("vehicleDecisionModal")).show();
    });

    $("#vehicleDecisionForm").on("submit", function (e) {
        e.preventDefault();
        const vehicleId = $("#decisionVehicleId").val();
        const action = $("#decisionAction").val();
        const reason = $("#decisionReason").val().trim();
        const $btn = $("#decisionSubmitBtn");
        $btn.prop("disabled", true).text("Submitting...");

        (async () => {
            try {
                const res = await authFetch(API_ENDPOINTS.VEHICLES.DECISION(vehicleId), {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        action,
                        rejection_reason: reason || null,
                    }),
                });
                const data = await res.json().catch(() => null);
                if (!res.ok) {
                    toastr.error(extractErrorMessage(data, "Decision failed."));
                    return;
                }
                bootstrap.Modal.getInstance(document.getElementById("vehicleDecisionModal"))?.hide();
                toastr.success(data.message || "Decision applied.");
                loadVehicles();
            } catch {
                toastr.error("Unable to reach server.");
            } finally {
                $btn.prop("disabled", false).text("Submit Decision");
            }
        })();
    });

    // Soft Delete Vehicle
    $(document).on("click", ".delete-vehicle-btn", async function () {
        const vehicleId = $(this).data("id");
        const result = await Swal.fire({
            icon: "warning",
            title: `Deactivate Vehicle #${vehicleId}?`,
            text: "Any active listing for this vehicle will also be deactivated.",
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
            loadVehicles();
        } catch {
            toastr.error("Unable to reach server.");
        }
    });

    loadVehicles();
});

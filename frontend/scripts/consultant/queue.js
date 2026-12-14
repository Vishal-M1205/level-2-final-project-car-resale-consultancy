$(document).ready(function () {
    const auth = requireRole(["CONSULTANT"]);
    if (!auth) return;

    let currentPage = 1;
    let totalPages = 1;

    async function loadQueue() {
        const params = new URLSearchParams({
            is_claimed: "false",
            status: "PENDING",
            page: String(currentPage),
            limit: "10",
        });
        const vehicleId = $("#filterQueueVehicleId").val().trim();
        const vehicleStatus = $("#filterQueueVehicleStatus").val();

        if (vehicleId) params.set("vehicle_id", vehicleId);
        if (vehicleStatus) params.set("vehicle_status", vehicleStatus);

        try {
            const res = await authFetch(`${API_ENDPOINTS.INSPECTIONS.LIST}?${params.toString()}`);
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                toastr.error(extractErrorMessage(data, "Failed to load inspection queue."));
                return;
            }
            totalPages = data.total_pages || 1;
            renderQueueTable(data.inspections || []);
            $("#queuePaginationInfo").text(
                `Page ${data.page} of ${Math.max(totalPages, 1)} (${data.total_inspections} unassigned)`
            );
            $("#prevQueuePage").prop("disabled", currentPage <= 1);
            $("#nextQueuePage").prop("disabled", currentPage >= totalPages);
        } catch {
            toastr.error("Unable to fetch inspection queue.");
        }
    }

    function renderQueueTable(inspections) {
        const $tbody = $("#queueTableBody");
        if (!inspections.length) {
            $tbody.html(
                '<tr><td colspan="7" class="text-center text-muted py-4">No unassigned inspections available right now.</td></tr>'
            );
            return;
        }

        const rows = inspections
            .map((insp) => {
                const v = insp.vehicle || {};
                const title = v.brand
                    ? `${escapeHtml(v.brand)} ${escapeHtml(v.model)} ${escapeHtml(v.variant || "")}`
                    : `Vehicle #${insp.vehicle_id}`;

                return `
                <tr>
                    <td>#${insp.id}</td>
                    <td>${title}</td>
                    <td><code>${escapeHtml(v.registration_number || "-")}</code></td>
                    <td>${v.manufacturing_year || "-"}</td>
                    <td>${escapeHtml(v.fuel_type || "-")} / ${escapeHtml(v.transmission || "-")}</td>
                    <td>${renderStatusBadge(insp.status)}</td>
                    <td class="text-end text-nowrap">
                        <button type="button" class="btn btn-outline-secondary btn-sm preview-vehicle-btn" data-vehicle-id="${insp.vehicle_id}" title="Preview Vehicle & Docs">
                            <i class="fa-solid fa-eye"></i>
                        </button>
                        <button type="button" class="btn btn-primary btn-sm claim-insp-btn" data-id="${insp.id}">
                            <i class="fa-solid fa-hand-pointer me-1"></i>Claim
                        </button>
                    </td>
                </tr>`;
            })
            .join("");

        $tbody.html(rows);
    }

    $("#queueFilterForm").on("submit", function (e) {
        e.preventDefault();
        currentPage = 1;
        loadQueue();
    });

    $("#resetQueueFilters").on("click", function () {
        $("#queueFilterForm")[0].reset();
        currentPage = 1;
        loadQueue();
    });

    $("#prevQueuePage").on("click", function () {
        if (currentPage > 1) {
            currentPage--;
            loadQueue();
        }
    });

    $("#nextQueuePage").on("click", function () {
        if (currentPage < totalPages) {
            currentPage++;
            loadQueue();
        }
    });

    $(document).on("click", ".preview-vehicle-btn", async function () {
        const vehicleId = $(this).data("vehicle-id");
        $("#queueVehicleContent").html('<p class="text-muted mb-0">Loading...</p>');
        new bootstrap.Modal(document.getElementById("queueVehicleModal")).show();

        try {
            const [vRes, dRes] = await Promise.all([
                authFetch(API_ENDPOINTS.VEHICLES.BY_ID(vehicleId)),
                authFetch(API_ENDPOINTS.VEHICLES.DOCUMENTS(vehicleId)),
            ]);
            const v = await vRes.json().catch(() => null);
            const docs = dRes.ok ? await dRes.json() : [];

            if (!vRes.ok || !v) {
                $("#queueVehicleContent").html('<p class="text-danger mb-0">Failed to load vehicle.</p>');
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

            $("#queueVehicleContent").html(`
                <div class="row g-2 mb-3 small">
                    <div class="col-md-6"><strong>Vehicle:</strong> ${escapeHtml(v.brand)} ${escapeHtml(v.model)} ${escapeHtml(v.variant || "")}</div>
                    <div class="col-md-6"><strong>Reg. Number:</strong> <code>${escapeHtml(v.registration_number)}</code></div>
                    <div class="col-md-6"><strong>Year / Seats:</strong> ${v.manufacturing_year} / ${v.seating_capacity} Seats</div>
                    <div class="col-md-6"><strong>Fuel / Trans:</strong> ${escapeHtml(v.fuel_type)} / ${escapeHtml(v.transmission)}</div>
                    <div class="col-md-6"><strong>Driven:</strong> ${Number(v.kilometers_driven).toLocaleString("en-IN")} km</div>
                    <div class="col-md-6"><strong>Expected Price:</strong> ${formatCurrency(v.expected_price)}</div>
                    <div class="col-12"><strong>Description:</strong> ${escapeHtml(v.description || "-")}</div>
                </div>
                <h6 class="fw-bold text-primary-dark">Uploaded Documents</h6>
                <ul class="list-group list-group-flush border rounded">${docsHtml}</ul>
            `);
        } catch {
            $("#queueVehicleContent").html('<p class="text-danger mb-0">Unable to reach server.</p>');
        }
    });

    $(document).on("click", ".claim-insp-btn", async function () {
        const inspId = $(this).data("id");
        const result = await Swal.fire({
            icon: "question",
            title: `Claim Inspection #${inspId}?`,
            text: "This will assign the inspection task to you.",
            showCancelButton: true,
            confirmButtonColor: "#1a365d",
            confirmButtonText: "Yes, Claim",
        });
        if (!result.isConfirmed) return;

        try {
            const res = await authFetch(API_ENDPOINTS.INSPECTIONS.CLAIM(inspId), {
                method: "POST",
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                toastr.error(extractErrorMessage(data, "Failed to claim inspection."));
                loadQueue();
                return;
            }
            toastr.success(`Inspection #${inspId} claimed! Check My Inspections.`);
            loadQueue();
        } catch {
            toastr.error("Unable to reach server.");
        }
    });

    loadQueue();
});

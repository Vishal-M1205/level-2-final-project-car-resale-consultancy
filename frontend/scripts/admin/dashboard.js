$(document).ready(async function () {
    const auth = requireRole(["ADMIN"]);
    if (!auth) return;

    try {
        const [vehiclesRes, inspectionsRes, listingsRes, transactionsRes] = await Promise.all([
            authFetch(`${API_ENDPOINTS.VEHICLES.LIST}?status=submitted&limit=5`),
            authFetch(`${API_ENDPOINTS.INSPECTIONS.LIST}?status=PENDING&limit=1`),
            authFetch(`${API_ENDPOINTS.LISTINGS.LIST}?status=ACTIVE&limit=1`),
            authFetch(`${API_ENDPOINTS.TRANSACTIONS.LIST}?limit=1`),
        ]);

        if (vehiclesRes.ok) {
            const vData = await vehiclesRes.json();
            $("#statSubmittedVehicles").text(vData.total_vehicles ?? 0);
            renderPendingVehicles(vData.vehicles || []);
        }

        if (inspectionsRes.ok) {
            const iData = await inspectionsRes.json();
            $("#statPendingInspections").text(iData.total_inspections ?? 0);
        }

        if (listingsRes.ok) {
            const lData = await listingsRes.json();
            $("#statActiveListings").text(lData.total_listings ?? 0);
        }

        if (transactionsRes.ok) {
            const tData = await transactionsRes.json();
            $("#statTotalTransactions").text(tData.total_transactions ?? 0);
        }
    } catch {
        toastr.error("Failed to load dashboard metrics.");
    }

    function renderPendingVehicles(vehicles) {
        const $tbody = $("#pendingVehiclesTableBody");
        if (!vehicles.length) {
            $tbody.html('<tr><td colspan="5" class="text-center text-muted py-4">No submitted vehicles awaiting review.</td></tr>');
            return;
        }

        const rows = vehicles
            .map(
                (v) => `
            <tr>
                <td>#${v.id}</td>
                <td>${escapeHtml(v.brand)} ${escapeHtml(v.model)} (${v.manufacturing_year})</td>
                <td><code>${escapeHtml(v.registration_number)}</code></td>
                <td>${formatCurrency(v.expected_price)}</td>
                <td>${renderStatusBadge(v.status)}</td>
            </tr>`
            )
            .join("");

        $tbody.html(rows);
    }
});

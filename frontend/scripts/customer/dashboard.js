$(document).ready(async function () {
    const auth = requireRole(["CUSTOMER"]);
    if (!auth) return;

    try {
        const [vehiclesRes, inspectionsRes, listingsRes, transactionsRes] = await Promise.all([
            authFetch(`${API_ENDPOINTS.VEHICLES.LIST}?limit=5`),
            authFetch(`${API_ENDPOINTS.INSPECTIONS.MY_INSPECTIONS}?limit=1`),
            authFetch(`${API_ENDPOINTS.LISTINGS.LIST}?status=ACTIVE&limit=1`),
            authFetch(`${API_ENDPOINTS.TRANSACTIONS.LIST}?limit=1`),
        ]);

        if (vehiclesRes.ok) {
            const vehicleData = await vehiclesRes.json();
            $("#statMyVehicles").text(vehicleData.total_vehicles ?? 0);
            renderRecentVehicles(vehicleData.vehicles || []);
        }

        if (inspectionsRes.ok) {
            const inspectionData = await inspectionsRes.json();
            $("#statMyInspections").text(inspectionData.total_inspections ?? 0);
        }

        if (listingsRes.ok) {
            const listingData = await listingsRes.json();
            $("#statMarketplaceCars").text(listingData.total_listings ?? 0);
        }

        if (transactionsRes.ok) {
            const transactionData = await transactionsRes.json();
            $("#statMyDeals").text(transactionData.total_transactions ?? 0);
        }
    } catch {
        toastr.error("Failed to load dashboard summary.");
    }

    function renderRecentVehicles(vehicles) {
        const $tbody = $("#customerRecentVehiclesBody");
        if (!vehicles.length) {
            $tbody.html(
                '<tr><td colspan="5" class="text-center text-muted py-4">You have not submitted any vehicles yet.</td></tr>'
            );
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

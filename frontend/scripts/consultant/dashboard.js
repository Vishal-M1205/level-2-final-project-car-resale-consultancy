$(document).ready(async function () {
    const auth = requireRole(["CONSULTANT"]);
    if (!auth) return;

    try {
        const [queueRes, myPendingRes, myCompletedRes, dealsRes] = await Promise.all([
            authFetch(`${API_ENDPOINTS.INSPECTIONS.LIST}?is_claimed=false&status=PENDING&limit=1`),
            authFetch(`${API_ENDPOINTS.INSPECTIONS.LIST}?mine=true&status=PENDING&limit=5`),
            authFetch(`${API_ENDPOINTS.INSPECTIONS.LIST}?mine=true&status=COMPLETED&limit=1`),
            authFetch(`${API_ENDPOINTS.TRANSACTIONS.LIST}?limit=1`),
        ]);

        if (queueRes.ok) {
            const qData = await queueRes.json();
            $("#statUnassignedQueue").text(qData.total_inspections ?? 0);
        }

        if (myPendingRes.ok) {
            const pData = await myPendingRes.json();
            $("#statMyPending").text(pData.total_inspections ?? 0);
            renderPendingInspections(pData.inspections || []);
        }

        if (myCompletedRes.ok) {
            const cData = await myCompletedRes.json();
            $("#statMyCompleted").text(cData.total_inspections ?? 0);
        }

        if (dealsRes.ok) {
            const dData = await dealsRes.json();
            $("#statFacilitatedDeals").text(dData.total_transactions ?? 0);
        }
    } catch {
        toastr.error("Failed to load dashboard metrics.");
    }

    function renderPendingInspections(inspections) {
        const $tbody = $("#consultantPendingBody");
        if (!inspections.length) {
            $tbody.html(
                '<tr><td colspan="5" class="text-center text-muted py-4">No pending inspections claimed. Visit Inspection Queue to claim one.</td></tr>'
            );
            return;
        }

        const rows = inspections
            .map((insp) => {
                const v = insp.vehicle || {};
                const title = v.brand ? `${escapeHtml(v.brand)} ${escapeHtml(v.model)}` : `Vehicle #${insp.vehicle_id}`;
                return `
                <tr>
                    <td>#${insp.id}</td>
                    <td>${title}</td>
                    <td><code>${escapeHtml(v.registration_number || "-")}</code></td>
                    <td>${v.manufacturing_year || "-"}</td>
                    <td>${renderStatusBadge(insp.status)}</td>
                </tr>`;
            })
            .join("");

        $tbody.html(rows);
    }
});

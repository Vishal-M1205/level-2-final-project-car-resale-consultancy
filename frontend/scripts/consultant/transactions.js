$(document).ready(function () {
    const auth = requireRole(["CONSULTANT"]);
    if (!auth) return;

    let currentPage = 1;
    let totalPages = 1;
    let cachedTransactions = [];

    async function loadTransactions() {
        const params = new URLSearchParams({ page: String(currentPage), limit: "10" });
        const status = $("#filterConsTxStatus").val();
        const fromDate = $("#filterConsTxFromDate").val();
        const toDate = $("#filterConsTxToDate").val();

        if (fromDate && toDate && fromDate > toDate) {
            toastr.warning("From Date cannot be after To Date.");
            return;
        }

        if (status) params.set("status", status);
        if (fromDate) params.set("from_date", fromDate);
        if (toDate) params.set("to_date", toDate);

        try {
            const res = await authFetch(`${API_ENDPOINTS.TRANSACTIONS.LIST}?${params.toString()}`);
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                toastr.error(extractErrorMessage(data, "Failed to load transactions."));
                return;
            }
            cachedTransactions = data.transactions || [];
            totalPages = data.total_pages || 1;
            renderTransactionsTable(cachedTransactions);
            $("#consTxPaginationInfo").text(
                `Page ${data.page} of ${Math.max(totalPages, 1)} (${data.total_transactions} transactions)`
            );
            $("#prevConsTxPage").prop("disabled", currentPage <= 1);
            $("#nextConsTxPage").prop("disabled", currentPage >= totalPages);
        } catch {
            toastr.error("Unable to fetch transactions.");
        }
    }

    function renderTransactionsTable(transactions) {
        const $tbody = $("#consTransactionsTableBody");
        if (!transactions.length) {
            $tbody.html(
                '<tr><td colspan="8" class="text-center text-muted py-4">No facilitated transactions found.</td></tr>'
            );
            return;
        }

        const rows = transactions
            .map((tx) => {
                const vehicleLabel =
                    tx.listing && tx.listing.vehicle
                        ? `${escapeHtml(tx.listing.vehicle.brand)} ${escapeHtml(tx.listing.vehicle.model)} (${escapeHtml(tx.listing.vehicle.registration_number)})`
                        : `Listing #${tx.listing_id}`;
                const buyerName = tx.buyer ? escapeHtml(tx.buyer.name) : `#${tx.buyer_id}`;
                const sellerName = tx.seller ? escapeHtml(tx.seller.name) : `#${tx.seller_id}`;

                return `
                <tr>
                    <td>#${tx.id}</td>
                    <td>${vehicleLabel}</td>
                    <td>${buyerName}</td>
                    <td>${sellerName}</td>
                    <td>${formatCurrency(tx.final_price)}</td>
                    <td>${renderStatusBadge(tx.status)}</td>
                    <td>${formatDate(tx.delivery_date)}</td>
                    <td class="text-end">
                        <button type="button" class="btn btn-outline-primary btn-sm view-cons-tx-btn" data-id="${tx.id}">
                            <i class="fa-solid fa-eye me-1"></i>View
                        </button>
                    </td>
                </tr>`;
            })
            .join("");

        $tbody.html(rows);
    }

    $("#consTxFilterForm").on("submit", function (e) {
        e.preventDefault();
        currentPage = 1;
        loadTransactions();
    });

    $("#resetConsTxFilters").on("click", function () {
        $("#consTxFilterForm")[0].reset();
        currentPage = 1;
        loadTransactions();
    });

    $("#prevConsTxPage").on("click", function () {
        if (currentPage > 1) {
            currentPage--;
            loadTransactions();
        }
    });

    $("#nextConsTxPage").on("click", function () {
        if (currentPage < totalPages) {
            currentPage++;
            loadTransactions();
        }
    });

    $(document).on("click", ".view-cons-tx-btn", function () {
        const txId = Number($(this).data("id"));
        const tx = cachedTransactions.find((t) => t.id === txId);
        if (!tx) return;

        const v = tx.listing && tx.listing.vehicle ? tx.listing.vehicle : {};
        $("#consTxDetailContent").html(`
            <div class="d-flex justify-content-between align-items-center mb-3">
                <div>
                    <h6 class="fw-bold text-primary-dark mb-1">${escapeHtml(v.brand || "")} ${escapeHtml(v.model || "")} (${escapeHtml(v.registration_number || "")})</h6>
                    <span class="text-muted small">Transaction #${tx.id}</span>
                </div>
                <div class="text-end">
                    <div class="fs-5 fw-bold text-primary-dark">${formatCurrency(tx.final_price)}</div>
                    ${renderStatusBadge(tx.status)}
                </div>
            </div>
            <div class="row g-2 small border-top pt-3">
                <div class="col-md-6"><strong>Buyer:</strong> ${tx.buyer ? escapeHtml(tx.buyer.name) + " (" + escapeHtml(tx.buyer.phone) + ")" : "#" + tx.buyer_id}</div>
                <div class="col-md-6"><strong>Seller:</strong> ${tx.seller ? escapeHtml(tx.seller.name) + " (" + escapeHtml(tx.seller.phone) + ")" : "#" + tx.seller_id}</div>
                <div class="col-md-6"><strong>Delivery Date:</strong> ${formatDate(tx.delivery_date)}</div>
                <div class="col-md-6"><strong>Created At:</strong> ${formatDate(tx.created_at)}</div>
                <div class="col-12 mt-2"><strong>Delivery Notes:</strong><br>${escapeHtml(tx.delivery_notes || "-")}</div>
            </div>
        `);

        new bootstrap.Modal(document.getElementById("consTxDetailModal")).show();
    });

    loadTransactions();
});

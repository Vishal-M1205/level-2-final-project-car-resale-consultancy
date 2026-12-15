$(document).ready(function () {
    const auth = requireRole(["ADMIN"]);
    if (!auth) return;

    let currentPage = 1;
    let totalPages = 1;
    let cachedTransactions = [];

    function initTransactionSelect2() {
        const $modal = $("#createTransactionModal");

        $("#txListingId").select2({
            theme: "bootstrap-5",
            width: "100%",
            dropdownParent: $modal,
            placeholder: "Search active listing by ID, brand, model, or reg no",
            allowClear: true,
            ajax: {
                delay: 250,
                transport: async function (params, success, failure) {
                    try {
                        const res = await authFetch(
                            `${API_ENDPOINTS.LISTINGS.LIST}?status=ACTIVE&limit=50`
                        );
                        if (!res.ok) {
                            failure();
                            return;
                        }
                        const data = await res.json();
                        success({ listings: data.listings || [], term: params.data.term || "" });
                    } catch (err) {
                        failure(err);
                    }
                },
                processResults: function (data) {
                    const term = data.term.trim().toLowerCase();
                    const filtered = data.listings.filter((l) => {
                        if (!term) return true;
                        const v = l.vehicle || {};
                        const searchable = [
                            `#${l.id}`,
                            String(l.id),
                            v.brand || "",
                            v.model || "",
                            v.registration_number || "",
                        ]
                            .join(" ")
                            .toLowerCase();
                        return searchable.includes(term);
                    });

                    return {
                        results: filtered.map((l) => {
                            const v = l.vehicle || {};
                            const label = v.brand
                                ? `#${l.id} - ${v.brand} ${v.model} (${v.registration_number}) - ${formatCurrency(l.listed_price)}`
                                : `Listing #${l.id} - ${formatCurrency(l.listed_price)}`;
                            return { id: l.id, text: label, listedPrice: l.listed_price };
                        }),
                    };
                },
            },
        });

        $("#txListingId").on("select2:select", function (e) {
            const selected = e.params.data;
            if (selected && selected.listedPrice && !$("#txFinalPrice").val()) {
                $("#txFinalPrice").val(selected.listedPrice);
            }
        });

        function buildUserSelect2($el, role, placeholder) {
            $el.select2({
                theme: "bootstrap-5",
                width: "100%",
                dropdownParent: $modal,
                placeholder,
                allowClear: true,
                ajax: {
                    delay: 250,
                    transport: async function (params, success, failure) {
                        try {
                            const query = new URLSearchParams({
                                role,
                                is_active: "true",
                                limit: "20",
                            });
                            if (params.data.term && params.data.term.trim()) {
                                query.set("search", params.data.term.trim());
                            }
                            const res = await authFetch(
                                `${API_ENDPOINTS.USERS.LIST}?${query.toString()}`
                            );
                            if (!res.ok) {
                                failure();
                                return;
                            }
                            const data = await res.json();
                            success(data);
                        } catch (err) {
                            failure(err);
                        }
                    },
                    processResults: function (data) {
                        const users = data.users || [];
                        return {
                            results: users.map((u) => ({
                                id: u.id,
                                text: `#${u.id} - ${u.name} (${u.phone} | ${u.email})`,
                            })),
                        };
                    },
                },
            });
        }

        buildUserSelect2(
            $("#txBuyerId"),
            "CUSTOMER",
            "Search buyer by name, phone, or email"
        );
        buildUserSelect2(
            $("#txConsultantId"),
            "CONSULTANT",
            "Optional: search consultant by name, phone, or email"
        );

        $("#txListingId, #txBuyerId, #txConsultantId").on("change", function () {
            $(this).valid();
        });
    }

    async function loadTransactions() {
        const params = new URLSearchParams({ page: String(currentPage), limit: "10" });
        const status = $("#filterTransactionStatus").val();
        const fromDate = $("#filterTransactionFromDate").val();
        const toDate = $("#filterTransactionToDate").val();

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
            $("#transactionsPaginationInfo").text(
                `Page ${data.page} of ${Math.max(totalPages, 1)} (${data.total_transactions} transactions)`
            );
            $("#prevTransactionsPage").prop("disabled", currentPage <= 1);
            $("#nextTransactionsPage").prop("disabled", currentPage >= totalPages);
        } catch {
            toastr.error("Unable to fetch transactions.");
        }
    }

    function renderTransactionsTable(transactions) {
        const $tbody = $("#transactionsTableBody");
        if (!transactions.length) {
            $tbody.html('<tr><td colspan="8" class="text-center text-muted py-4">No transactions found.</td></tr>');
            return;
        }

        const rows = transactions
            .map((tx) => {
                const vehicleLabel =
                    tx.listing && tx.listing.vehicle
                        ? `${escapeHtml(tx.listing.vehicle.brand)} ${escapeHtml(tx.listing.vehicle.model)} (#${tx.listing_id})`
                        : `Listing #${tx.listing_id}`;
                const buyerName = tx.buyer ? escapeHtml(tx.buyer.name) : `#${tx.buyer_id}`;
                const sellerName = tx.seller ? escapeHtml(tx.seller.name) : `#${tx.seller_id}`;
                const editBtn =
                    tx.status !== "CANCELLED"
                        ? `<button class="btn btn-outline-primary btn-sm edit-tx-btn" data-id="${tx.id}" title="Update Transaction">
                               <i class="fa-solid fa-pen"></i>
                           </button>`
                        : '<span class="text-muted small">Cancelled</span>';

                return `
                <tr>
                    <td>#${tx.id}</td>
                    <td>${vehicleLabel}</td>
                    <td>${buyerName}</td>
                    <td>${sellerName}</td>
                    <td>${formatCurrency(tx.final_price)}</td>
                    <td>${renderStatusBadge(tx.status)}</td>
                    <td>${formatDate(tx.delivery_date)}</td>
                    <td class="text-end">${editBtn}</td>
                </tr>`;
            })
            .join("");

        $tbody.html(rows);
    }

    $("#transactionFilterForm").on("submit", function (e) {
        e.preventDefault();
        currentPage = 1;
        loadTransactions();
    });

    $("#resetTransactionFilters").on("click", function () {
        $("#transactionFilterForm")[0].reset();
        currentPage = 1;
        loadTransactions();
    });

    $("#prevTransactionsPage").on("click", function () {
        if (currentPage > 1) {
            currentPage--;
            loadTransactions();
        }
    });

    $("#nextTransactionsPage").on("click", function () {
        if (currentPage < totalPages) {
            currentPage++;
            loadTransactions();
        }
    });

    const createTxValidator = $("#createTransactionForm").validate({
        ...BOOTSTRAP_VALIDATION_CONFIG,
        errorPlacement: function (error, element) {
            if (element.hasClass("select2-hidden-accessible")) {
                error.insertAfter(element.next(".select2-container"));
            } else {
                error.insertAfter(element);
            }
        },
        rules: {
            listing_id: { required: true },
            buyer_id: { required: true },
            final_price: { required: true, number: true, min: 1 },
        },
        submitHandler: function (form, event) {
            if (event) event.preventDefault();
            const $btn = $("#createTransactionSubmitBtn");
            $btn.prop("disabled", true).text("Recording...");

            const consultantVal = $("#txConsultantId").val();
            const deliveryDateVal = $("#txDeliveryDate").val();
            const payload = {
                listing_id: Number($("#txListingId").val()),
                buyer_id: Number($("#txBuyerId").val()),
                final_price: Number($("#txFinalPrice").val()),
                consultant_id: consultantVal ? Number(consultantVal) : null,
                delivery_date: deliveryDateVal ? new Date(deliveryDateVal).toISOString() : null,
                delivery_notes: $("#txDeliveryNotes").val().trim() || null,
            };

            (async () => {
                try {
                    const res = await authFetch(API_ENDPOINTS.TRANSACTIONS.CREATE, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(payload),
                    });
                    const data = await res.json().catch(() => null);
                    if (!res.ok) {
                        toastr.error(extractErrorMessage(data, "Failed to record transaction."));
                        return;
                    }
                    bootstrap.Modal.getInstance(
                        document.getElementById("createTransactionModal")
                    )?.hide();
                    form.reset();
                    $("#txListingId, #txBuyerId, #txConsultantId").val(null).trigger("change");
                    toastr.success("Resale transaction recorded.");
                    loadTransactions();
                } catch {
                    toastr.error("Unable to reach server.");
                } finally {
                    $btn.prop("disabled", false).text("Record Deal");
                }
            })();
            return false;
        },
    });

    $("#createTransactionModal").on("hidden.bs.modal", function () {
        createTxValidator.resetForm();
        $("#createTransactionForm").find(".is-invalid").removeClass("is-invalid");
        $("#txListingId, #txBuyerId, #txConsultantId").val(null).trigger("change");
    });

    $(document).on("click", ".edit-tx-btn", function () {
        const txId = Number($(this).data("id"));
        const tx = cachedTransactions.find((t) => t.id === txId);
        if (!tx) return;

        $("#editTransactionId").val(tx.id);
        $("#editTxStatus").val("");
        $("#editTxFinalPrice").val(tx.final_price);
        $("#editTxDeliveryDate").val("");
        $("#editTxDeliveryNotes").val(tx.delivery_notes || "");

        new bootstrap.Modal(document.getElementById("editTransactionModal")).show();
    });

    $("#editTransactionForm").on("submit", function (e) {
        e.preventDefault();
        const txId = $("#editTransactionId").val();
        const newStatus = $("#editTxStatus").val();
        const finalPrice = $("#editTxFinalPrice").val();
        const deliveryDate = $("#editTxDeliveryDate").val();
        const deliveryNotes = $("#editTxDeliveryNotes").val().trim();

        const payload = {};
        if (newStatus) payload.status = newStatus;
        if (finalPrice) payload.final_price = Number(finalPrice);
        if (deliveryDate) payload.delivery_date = new Date(deliveryDate).toISOString();
        if (deliveryNotes) payload.delivery_notes = deliveryNotes;

        if (!Object.keys(payload).length) {
            toastr.warning("No changes provided.");
            return;
        }

        (async () => {
            if (newStatus === "CANCELLED") {
                const confirm = await Swal.fire({
                    icon: "warning",
                    title: `Cancel Transaction #${txId}?`,
                    text: "Cancelling restores the listing to ACTIVE and the vehicle to approved.",
                    showCancelButton: true,
                    confirmButtonColor: "#dc2626",
                    confirmButtonText: "Confirm Cancel",
                });
                if (!confirm.isConfirmed) return;
            }

            const $btn = $("#editTransactionSubmitBtn");
            $btn.prop("disabled", true).text("Saving...");
            try {
                const res = await authFetch(API_ENDPOINTS.TRANSACTIONS.UPDATE(txId), {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                });
                const data = await res.json().catch(() => null);
                if (!res.ok) {
                    toastr.error(extractErrorMessage(data, "Failed to update transaction."));
                    return;
                }
                bootstrap.Modal.getInstance(
                    document.getElementById("editTransactionModal")
                )?.hide();
                toastr.success("Transaction updated.");
                loadTransactions();
            } catch {
                toastr.error("Unable to reach server.");
            } finally {
                $btn.prop("disabled", false).text("Save Changes");
            }
        })();
    });

    initTransactionSelect2();
    loadTransactions();
});

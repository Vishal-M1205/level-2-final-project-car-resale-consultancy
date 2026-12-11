$(document).ready(function () {
    const auth = requireRole(["ADMIN"]);
    if (!auth) return;

    registerCommonValidators();
    applyDobBounds("#consultantDob");

    let currentPage = 1;
    let totalPages = 1;
    let cachedUsers = [];

    async function loadUsers() {
        const params = new URLSearchParams({ page: String(currentPage), limit: "10" });
        const search = $("#filterSearch").val().trim();
        const role = $("#filterRole").val();
        const isActive = $("#filterActive").val();
        const sortBy = $("#filterSortBy").val();

        if (search) params.set("search", search);
        if (role) params.set("role", role);
        if (isActive !== "") params.set("is_active", isActive);
        if (sortBy) params.set("sort_by", sortBy);

        try {
            const res = await authFetch(`${API_ENDPOINTS.USERS.LIST}?${params.toString()}`);
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                toastr.error(extractErrorMessage(data, "Failed to load users."));
                return;
            }
            cachedUsers = data.users || [];
            totalPages = data.total_pages || 1;
            renderUsersTable(cachedUsers);
            $("#usersPaginationInfo").text(
                `Page ${data.page} of ${Math.max(totalPages, 1)} (${data.total_users} users)`
            );
            $("#prevUsersPage").prop("disabled", currentPage <= 1);
            $("#nextUsersPage").prop("disabled", currentPage >= totalPages);
        } catch {
            toastr.error("Unable to fetch users.");
        }
    }

    function renderUsersTable(users) {
        const $tbody = $("#usersTableBody");
        if (!users.length) {
            $tbody.html('<tr><td colspan="8" class="text-center text-muted py-4">No users found.</td></tr>');
            return;
        }

        const rows = users
            .map((u) => {
                const statusBadge = u.is_active
                    ? '<span class="status-badge badge-active">ACTIVE</span>'
                    : '<span class="status-badge badge-inactive">INACTIVE</span>';
                const location = [u.district, u.state].filter(Boolean).join(", ") || "-";
                const deactivateBtn = u.is_active
                    ? `<button class="btn btn-outline-danger btn-sm deactivate-user-btn" data-id="${u.id}" title="Deactivate">
                           <i class="fa-solid fa-user-slash"></i>
                       </button>`
                    : "";

                return `
                <tr>
                    <td>#${u.id}</td>
                    <td>${escapeHtml(u.name)}</td>
                    <td>${escapeHtml(u.email)}</td>
                    <td>${escapeHtml(u.phone)}</td>
                    <td><span class="badge text-bg-light border">${escapeHtml(u.role)}</span></td>
                    <td>${escapeHtml(location)}</td>
                    <td>${statusBadge}</td>
                    <td class="text-end text-nowrap">
                        <button class="btn btn-outline-primary btn-sm edit-user-btn" data-id="${u.id}" title="Edit">
                            <i class="fa-solid fa-pen"></i>
                        </button>
                        ${deactivateBtn}
                    </td>
                </tr>`;
            })
            .join("");

        $tbody.html(rows);
    }

    $("#userFilterForm").on("submit", function (e) {
        e.preventDefault();
        currentPage = 1;
        loadUsers();
    });

    $("#resetUserFilters").on("click", function () {
        $("#userFilterForm")[0].reset();
        currentPage = 1;
        loadUsers();
    });

    $("#prevUsersPage").on("click", function () {
        if (currentPage > 1) {
            currentPage--;
            loadUsers();
        }
    });

    $("#nextUsersPage").on("click", function () {
        if (currentPage < totalPages) {
            currentPage++;
            loadUsers();
        }
    });

    // Register Consultant
    const consultantValidator = $("#registerConsultantForm").validate({
        ...BOOTSTRAP_VALIDATION_CONFIG,
        rules: {
            name: { required: true, minlength: 2, maxlength: 100, alphaSpaces: true },
            email: { required: true, strictEmail: true },
            password: { required: true, minlength: 8, maxlength: 32, strongPassword: true },
            phone: { required: true, indianPhone: true },
            dob: { required: true, validDob18To100: true },
            gender: { required: true },
            address_line_1: { required: true, minlength: 2, maxlength: 255 },
            address_line_2: { maxlength: 255 },
            district: { required: true, minlength: 2, maxlength: 100 },
            state: { required: true, minlength: 2, maxlength: 100 },
            pincode: { required: true, validPincode: true },
        },
        submitHandler: function (form, event) {
            if (event) event.preventDefault();
            const $btn = $("#registerConsultantSubmitBtn");
            $btn.prop("disabled", true).text("Creating...");

            const formEl = $(form);
            const address2 = formEl.find("[name='address_line_2']").val().trim();
            const payload = {
                name: formEl.find("[name='name']").val().trim(),
                email: formEl.find("[name='email']").val().trim(),
                password: formEl.find("[name='password']").val(),
                phone: formEl.find("[name='phone']").val().trim(),
                age: calculateAgeFromDob(formEl.find("[name='dob']").val()),
                gender: formEl.find("[name='gender']").val(),
                address_line_1: formEl.find("[name='address_line_1']").val().trim(),
                address_line_2: address2 || null,
                district: formEl.find("[name='district']").val().trim(),
                state: formEl.find("[name='state']").val().trim(),
                pincode: formEl.find("[name='pincode']").val().trim(),
            };

            (async () => {
                try {
                    const res = await authFetch(API_ENDPOINTS.AUTH.REGISTER_CONSULTANT, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(payload),
                    });
                    const data = await res.json().catch(() => null);
                    if (!res.ok) {
                        toastr.error(extractErrorMessage(data, "Failed to register consultant."));
                        return;
                    }
                    bootstrap.Modal.getInstance(
                        document.getElementById("registerConsultantModal")
                    )?.hide();
                    form.reset();
                    toastr.success("Consultant account created.");
                    loadUsers();
                } catch {
                    toastr.error("Unable to reach server.");
                } finally {
                    $btn.prop("disabled", false).text("Create Consultant");
                }
            })();
            return false;
        },
    });

    // Open Edit User Modal
    $(document).on("click", ".edit-user-btn", function () {
        const userId = Number($(this).data("id"));
        const user = cachedUsers.find((u) => u.id === userId);
        if (!user) return;

        $("#editUserId").val(user.id);
        $("#editUserName").val(user.name || "");
        $("#editUserPhone").val(user.phone || "");
        $("#editUserAge").val(user.age || "");
        $("#editUserGender").val(user.gender || "MALE");
        $("#editUserAddress1").val(user.address_line_1 || "");
        $("#editUserAddress2").val(user.address_line_2 || "");
        $("#editUserDistrict").val(user.district || "");
        $("#editUserState").val(user.state || "");
        $("#editUserPincode").val(user.pincode || "");

        new bootstrap.Modal(document.getElementById("editUserModal")).show();
    });

    const editUserValidator = $("#editUserForm").validate({
        ...BOOTSTRAP_VALIDATION_CONFIG,
        rules: {
            name: { minlength: 2, maxlength: 100 },
            phone: { indianPhone: true },
            age: { digits: true, min: 18, max: 100 },
            pincode: { validPincode: true },
        },
        submitHandler: function (form, event) {
            if (event) event.preventDefault();
            const userId = $("#editUserId").val();
            const $btn = $("#editUserSubmitBtn");
            $btn.prop("disabled", true).text("Saving...");

            const payload = {};
            const fields = {
                name: $("#editUserName").val().trim(),
                phone: $("#editUserPhone").val().trim(),
                age: $("#editUserAge").val() ? Number($("#editUserAge").val()) : null,
                gender: $("#editUserGender").val(),
                address_line_1: $("#editUserAddress1").val().trim(),
                address_line_2: $("#editUserAddress2").val().trim(),
                district: $("#editUserDistrict").val().trim(),
                state: $("#editUserState").val().trim(),
                pincode: $("#editUserPincode").val().trim(),
            };
            Object.entries(fields).forEach(([k, v]) => {
                if (v !== "" && v !== null && v !== undefined) payload[k] = v;
            });

            (async () => {
                try {
                    const res = await authFetch(API_ENDPOINTS.USERS.UPDATE(userId), {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(payload),
                    });
                    const data = await res.json().catch(() => null);
                    if (!res.ok) {
                        toastr.error(extractErrorMessage(data, "Failed to update user."));
                        return;
                    }
                    bootstrap.Modal.getInstance(document.getElementById("editUserModal"))?.hide();
                    toastr.success("User updated.");
                    loadUsers();
                } catch {
                    toastr.error("Unable to reach server.");
                } finally {
                    $btn.prop("disabled", false).text("Save Changes");
                }
            })();
            return false;
        },
    });

    // Soft Delete User
    $(document).on("click", ".deactivate-user-btn", async function () {
        const userId = $(this).data("id");
        const result = await Swal.fire({
            icon: "warning",
            title: `Deactivate User #${userId}?`,
            text: "This will deactivate the user, their vehicles, and active listings.",
            showCancelButton: true,
            confirmButtonColor: "#dc2626",
            confirmButtonText: "Deactivate",
        });
        if (!result.isConfirmed) return;

        try {
            const res = await authFetch(API_ENDPOINTS.USERS.DELETE(userId), { method: "DELETE" });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                toastr.error(extractErrorMessage(data, "Failed to deactivate user."));
                return;
            }
            toastr.success(data.message || "User deactivated.");
            loadUsers();
        } catch {
            toastr.error("Unable to reach server.");
        }
    });

    $("#registerConsultantModal").on("hidden.bs.modal", function () {
        consultantValidator.resetForm();
        $("#registerConsultantForm").find(".is-invalid").removeClass("is-invalid");
    });

    $("#editUserModal").on("hidden.bs.modal", function () {
        editUserValidator.resetForm();
        $("#editUserForm").find(".is-invalid").removeClass("is-invalid");
    });

    loadUsers();
});

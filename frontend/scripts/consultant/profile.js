$(document).ready(async function () {
    const auth = requireRole(["CONSULTANT"]);
    if (!auth) return;

    registerCommonValidators();

    function populateProfile(user) {
        $("#profileUserId").text(`#${user.id}`);
        $("#profileEmail").text(user.email || "-");
        $("#profileRole").text(user.role || "-");
        $("#profileStatus").html(
            user.is_active
                ? '<span class="status-badge badge-active">ACTIVE</span>'
                : '<span class="status-badge badge-inactive">INACTIVE</span>'
        );
        $("#profileCreatedAt").text(formatDate(user.created_at));

        $("#profName").val(user.name || "");
        $("#profPhone").val(user.phone || "");
        $("#profAge").val(user.age || "");
        $("#profGender").val(user.gender || "MALE");
        $("#profAddress1").val(user.address_line_1 || "");
        $("#profAddress2").val(user.address_line_2 || "");
        $("#profDistrict").val(user.district || "");
        $("#profState").val(user.state || "");
        $("#profPincode").val(user.pincode || "");
    }

    try {
        const res = await authFetch(API_ENDPOINTS.USERS.ME);
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) {
            toastr.error(extractErrorMessage(data, "Failed to load profile."));
            return;
        }
        populateProfile(data);
    } catch {
        toastr.error("Unable to fetch profile.");
    }

    $("#consultantProfileForm").validate({
        ...BOOTSTRAP_VALIDATION_CONFIG,
        rules: {
            name: { required: true, minlength: 2, maxlength: 100, alphaSpaces: true },
            phone: { required: true, indianPhone: true },
            age: { digits: true, min: 18, max: 100 },
            address_line_1: { minlength: 2, maxlength: 255 },
            address_line_2: { maxlength: 255 },
            district: { minlength: 2, maxlength: 100 },
            state: { minlength: 2, maxlength: 100 },
            pincode: { validPincode: true },
        },
        submitHandler: function (form, event) {
            if (event) event.preventDefault();
            const $btn = $("#saveProfileBtn");
            $btn.prop("disabled", true).text("Saving...");

            const payload = {};
            const fields = {
                name: $("#profName").val().trim(),
                phone: $("#profPhone").val().trim(),
                age: $("#profAge").val() ? Number($("#profAge").val()) : null,
                gender: $("#profGender").val(),
                address_line_1: $("#profAddress1").val().trim(),
                address_line_2: $("#profAddress2").val().trim(),
                district: $("#profDistrict").val().trim(),
                state: $("#profState").val().trim(),
                pincode: $("#profPincode").val().trim(),
            };

            Object.entries(fields).forEach(([key, val]) => {
                if (val !== "" && val !== null && val !== undefined) {
                    payload[key] = val;
                }
            });

            (async () => {
                try {
                    const res = await authFetch(API_ENDPOINTS.USERS.ME, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(payload),
                    });
                    const data = await res.json().catch(() => null);
                    if (!res.ok) {
                        toastr.error(extractErrorMessage(data, "Failed to update profile."));
                        return;
                    }
                    populateProfile(data);
                    $("#consultantUserName").text(data.name || data.email);
                    toastr.success("Profile updated successfully.");
                } catch {
                    toastr.error("Unable to reach server.");
                } finally {
                    $btn.prop("disabled", false).text("Save Changes");
                }
            })();

            return false;
        },
    });
});

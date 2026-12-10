const API_BASE_URL = "http://127.0.0.1:8000";

toastr.options = {
    closeButton: true,
    progressBar: true,
    positionClass: "toast-top-right",
    timeOut: 3500,
};

function extractErrorMessage(errData, fallback) {
    if (!errData) return fallback;
    if (typeof errData.detail === "string") return errData.detail;
    if (Array.isArray(errData.detail) && errData.detail.length > 0) {
        return errData.detail.map((item) => item.msg).join(", ");
    }
    return fallback;
}

$(document).ready(function () {
    $.validator.addMethod(
        "alphaSpaces",
        function (value, element) {
            return this.optional(element) || /^[A-Za-z\s]+$/.test(value.trim());
        },
        "Name can only contain alphabets and spaces."
    );

    $.validator.addMethod(
        "strongPassword",
        function (value, element) {
            return (
                this.optional(element) ||
                (/[A-Z]/.test(value) &&
                    /[a-z]/.test(value) &&
                    /\d/.test(value) &&
                    /[!@#$%^&*(),.?":{}]/.test(value))
            );
        },
        "Must include uppercase, lowercase, digit, and special character."
    );

    $.validator.addMethod(
        "indianPhone",
        function (value, element) {
            return this.optional(element) || /^[6-9]\d{9}$/.test(value.trim());
        },
        "Enter a valid 10-digit mobile number."
    );

    $.validator.addMethod(
        "validPincode",
        function (value, element) {
            return this.optional(element) || /^\d{6}$/.test(value.trim());
        },
        "Pincode must be exactly 6 digits."
    );

    const bootstrapValidationConfig = {
        errorElement: "div",
        errorClass: "invalid-feedback",
        highlight: function (element) {
            $(element).addClass("is-invalid").removeClass("is-valid");
        },
        unhighlight: function (element) {
            $(element).removeClass("is-invalid");
        },
        errorPlacement: function (error, element) {
            error.insertAfter(element);
        },
    };

    const loginValidator = $("#loginForm").validate({
        ...bootstrapValidationConfig,
        rules: {
            username: {
                required: true,
                email: true,
            },
            password: {
                required: true,
            },
        },
        messages: {
            username: {
                required: "Email is required.",
                email: "Enter a valid email address.",
            },
            password: {
                required: "Password is required.",
            },
        },
        submitHandler: async function (form) {
            const $btn = $("#loginSubmitBtn");
            $btn.prop("disabled", true).text("Signing in...");

            const formBody = new URLSearchParams({
                username: $("#loginEmail").val().trim(),
                password: $("#loginPassword").val(),
            });

            try {
                const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
                    method: "POST",
                    headers: { "Content-Type": "application/x-www-form-urlencoded" },
                    body: formBody,
                });
                const data = await res.json().catch(() => null);

                if (!res.ok) {
                    toastr.error(extractErrorMessage(data, `Login failed (${res.status}).`));
                    return;
                }

                localStorage.setItem("access_token", data.access_token);
                localStorage.setItem("refresh_token", data.refresh_token);

                const loginModalEl = document.getElementById("loginModal");
                const loginModal = bootstrap.Modal.getInstance(loginModalEl);
                if (loginModal) loginModal.hide();
                form.reset();

                Swal.fire({
                    icon: "success",
                    title: "Welcome back!",
                    text: "Signed in successfully.",
                    timer: 1800,
                    showConfirmButton: false,
                });
            } catch {
                toastr.error("Unable to reach server. Please try again.");
            } finally {
                $btn.prop("disabled", false).text("Sign In");
            }
        },
    });

    const signupValidator = $("#signupForm").validate({
        ...bootstrapValidationConfig,
        rules: {
            name: {
                required: true,
                minlength: 2,
                maxlength: 100,
                alphaSpaces: true,
            },
            email: {
                required: true,
                email: true,
            },
            password: {
                required: true,
                minlength: 8,
                maxlength: 32,
                strongPassword: true,
            },
            phone: {
                required: true,
                indianPhone: true,
            },
            age: {
                required: true,
                digits: true,
                min: 18,
                max: 100,
            },
            gender: {
                required: true,
            },
            address_line_1: {
                required: true,
                minlength: 2,
                maxlength: 255,
            },
            address_line_2: {
                maxlength: 255,
            },
            district: {
                required: true,
                minlength: 2,
                maxlength: 100,
            },
            state: {
                required: true,
                minlength: 2,
                maxlength: 100,
            },
            pincode: {
                required: true,
                validPincode: true,
            },
        },
        submitHandler: async function (form) {
            const $btn = $("#signupSubmitBtn");
            $btn.prop("disabled", true).text("Creating account...");

            const addressLine2 = $("#signupAddress2").val().trim();
            const payload = {
                name: $("#signupName").val().trim(),
                email: $("#signupEmail").val().trim(),
                password: $("#signupPassword").val(),
                phone: $("#signupPhone").val().trim(),
                age: Number($("#signupAge").val()),
                gender: $("#signupGender").val(),
                address_line_1: $("#signupAddress1").val().trim(),
                address_line_2: addressLine2 || null,
                district: $("#signupDistrict").val().trim(),
                state: $("#signupState").val().trim(),
                pincode: $("#signupPincode").val().trim(),
            };

            try {
                const res = await fetch(`${API_BASE_URL}/api/auth/register/user`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                });
                const data = await res.json().catch(() => null);

                if (!res.ok) {
                    toastr.error(extractErrorMessage(data, `Registration failed (${res.status}).`));
                    return;
                }

                const signupModalEl = document.getElementById("signupModal");
                const signupModal = bootstrap.Modal.getInstance(signupModalEl);
                if (signupModal) signupModal.hide();
                form.reset();

                await Swal.fire({
                    icon: "success",
                    title: "Account Created",
                    text: "Your customer account is ready. Please sign in.",
                    confirmButtonColor: "#1a365d",
                });

                const loginModal = new bootstrap.Modal(document.getElementById("loginModal"));
                loginModal.show();
            } catch {
                toastr.error("Unable to reach server. Please try again.");
            } finally {
                $btn.prop("disabled", false).text("Create Customer Account");
            }
        },
    });

    $("#loginModal").on("hidden.bs.modal", function () {
        loginValidator.resetForm();
        $("#loginForm").find(".is-invalid").removeClass("is-invalid");
    });

    $("#signupModal").on("hidden.bs.modal", function () {
        signupValidator.resetForm();
        $("#signupForm").find(".is-invalid").removeClass("is-invalid");
    });
});

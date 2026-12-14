$(document).ready(function () {
    registerCommonValidators();
    applyDobBounds("#signupDob");

    const loginValidator = $("#loginForm").validate({
        ...BOOTSTRAP_VALIDATION_CONFIG,
        rules: {
            username: {
                required: true,
                strictEmail: true,
            },
            password: {
                required: true,
            },
        },
        messages: {
            username: {
                required: "Email is required.",
            },
            password: {
                required: "Password is required.",
            },
        },
        submitHandler: function (form, event) {
            if (event) event.preventDefault();
            const $btn = $("#loginSubmitBtn");
            $btn.prop("disabled", true).text("Signing in...");

            const formBody = new URLSearchParams({
                username: $("#loginEmail").val().trim(),
                password: $("#loginPassword").val(),
            });

            (async () => {
                try {
                    const res = await fetch(API_ENDPOINTS.AUTH.LOGIN, {
                        method: "POST",
                        headers: { "Content-Type": "application/x-www-form-urlencoded" },
                        body: formBody,
                    });
                    const data = await res.json().catch(() => null);

                    if (!res.ok) {
                        toastr.error(extractErrorMessage(data, `Login failed (${res.status}).`));
                        return;
                    }

                    saveAuthTokens(data.access_token, data.refresh_token);

                    const tokenPayload = parseJwt(data.access_token);
                    const userRole = tokenPayload ? tokenPayload.role : null;

                    const loginModalEl = document.getElementById("loginModal");
                    const loginModal = bootstrap.Modal.getInstance(loginModalEl);
                    if (loginModal) loginModal.hide();
                    form.reset();

                    await Swal.fire({
                        icon: "success",
                        title: "Welcome back!",
                        text: "Signed in successfully.",
                        timer: 1200,
                        showConfirmButton: false,
                    });

                    if (userRole === "ADMIN") {
                        window.location.href = "./pages/admin/dashboard.html";
                    } else if (userRole === "CONSULTANT") {
                        window.location.href = "./pages/consultant/dashboard.html";
                    } else if (userRole === "CUSTOMER") {
                        window.location.href = "./pages/customer/dashboard.html";
                    }
                } catch {
                    toastr.error("Unable to reach server. Please try again.");
                } finally {
                    $btn.prop("disabled", false).text("Sign In");
                }
            })();

            return false;
        },
    });

    const signupValidator = $("#signupForm").validate({
        ...BOOTSTRAP_VALIDATION_CONFIG,
        rules: {
            name: {
                required: true,
                minlength: 2,
                maxlength: 100,
                alphaSpaces: true,
            },
            email: {
                required: true,
                strictEmail: true,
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
            dob: {
                required: true,
                validDob18To100: true,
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
        submitHandler: function (form, event) {
            if (event) event.preventDefault();
            const $btn = $("#signupSubmitBtn");
            $btn.prop("disabled", true).text("Creating account...");

            const addressLine2 = $("#signupAddress2").val().trim();
            const payload = {
                name: $("#signupName").val().trim(),
                email: $("#signupEmail").val().trim(),
                password: $("#signupPassword").val(),
                phone: $("#signupPhone").val().trim(),
                age: calculateAgeFromDob($("#signupDob").val()),
                gender: $("#signupGender").val(),
                address_line_1: $("#signupAddress1").val().trim(),
                address_line_2: addressLine2 || null,
                district: $("#signupDistrict").val().trim(),
                state: $("#signupState").val().trim(),
                pincode: $("#signupPincode").val().trim(),
            };

            (async () => {
                try {
                    const res = await fetch(API_ENDPOINTS.AUTH.REGISTER_USER, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(payload),
                    });
                    const data = await res.json().catch(() => null);

                    if (!res.ok) {
                        toastr.error(
                            extractErrorMessage(data, `Registration failed (${res.status}).`)
                        );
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
            })();

            return false;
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

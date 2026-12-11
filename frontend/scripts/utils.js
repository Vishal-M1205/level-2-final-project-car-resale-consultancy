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

function saveAuthTokens(accessToken, refreshToken) {
    localStorage.setItem("access_token", accessToken);
    localStorage.setItem("refresh_token", refreshToken);
}

function clearAuthTokens() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
}

function getAccessToken() {
    return localStorage.getItem("access_token");
}

function getRefreshToken() {
    return localStorage.getItem("refresh_token");
}

function parseJwt(token) {
    try {
        const base64Url = token.split(".")[1];
        const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
        const jsonPayload = decodeURIComponent(
            atob(base64)
                .split("")
                .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
                .join("")
        );
        return JSON.parse(jsonPayload);
    } catch {
        return null;
    }
}

function requireRole(allowedRoles, loginRedirectPath = "../../index.html") {
    const token = getAccessToken();
    const payload = token ? parseJwt(token) : null;
    if (!payload || !payload.role || !allowedRoles.includes(payload.role)) {
        clearAuthTokens();
        window.location.href = loginRedirectPath;
        return null;
    }
    return payload;
}

async function tryRefreshToken() {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return false;

    try {
        const res = await fetch(API_ENDPOINTS.AUTH.REFRESH, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refresh_token: refreshToken }),
        });
        if (!res.ok) return false;
        const data = await res.json().catch(() => null);
        if (!data || !data.access_token) return false;
        saveAuthTokens(data.access_token, data.refresh_token || refreshToken);
        return true;
    } catch {
        return false;
    }
}

async function authFetch(url, options = {}, loginRedirectPath = "../../index.html") {
    const headers = { ...(options.headers || {}) };
    const token = getAccessToken();
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    let res = await fetch(url, { ...options, headers });

    if (res.status === 401) {
        const refreshed = await tryRefreshToken();
        if (refreshed) {
            headers.Authorization = `Bearer ${getAccessToken()}`;
            res = await fetch(url, { ...options, headers });
        } else {
            clearAuthTokens();
            window.location.href = loginRedirectPath;
            throw new Error("Session expired");
        }
    }

    return res;
}

function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function formatCurrency(value) {
    if (value === null || value === undefined || value === "") return "-";
    const num = Number(value);
    if (Number.isNaN(num)) return String(value);
    return "Rs. " + num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDate(isoString) {
    if (!isoString) return "-";
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return String(isoString);
    return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function renderStatusBadge(status) {
    const normalized = String(status || "").toLowerCase();
    return `<span class="status-badge badge-${escapeHtml(normalized)}">${escapeHtml(status)}</span>`;
}

function formatIsoDateLocal(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function applyDobBounds(selector) {
    const today = new Date();
    const maxDate = new Date(today.getFullYear() - 18, today.getMonth(), today.getDate());
    const minDate = new Date(today.getFullYear() - 100, today.getMonth(), today.getDate());

    $(selector)
        .attr("max", formatIsoDateLocal(maxDate))
        .attr("min", formatIsoDateLocal(minDate));
}

function calculateAgeFromDob(dobString) {
    if (!dobString) return null;
    const parts = dobString.split("-");
    if (parts.length !== 3) return null;

    const birthYear = Number(parts[0]);
    const birthMonth = Number(parts[1]) - 1;
    const birthDay = Number(parts[2]);

    const today = new Date();
    let age = today.getFullYear() - birthYear;
    const monthDiff = today.getMonth() - birthMonth;
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDay)) {
        age--;
    }
    return age;
}

const BOOTSTRAP_VALIDATION_CONFIG = {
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

function registerCommonValidators() {
    if (!$.validator) return;

    const STRICT_EMAIL_REGEX =
        /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/;

    $.validator.addMethod(
        "strictEmail",
        function (value, element) {
            return this.optional(element) || STRICT_EMAIL_REGEX.test(value.trim());
        },
        "Enter a valid email address (e.g., name@example.com)."
    );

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

    $.validator.addMethod(
        "validDob18To100",
        function (value, element) {
            if (this.optional(element)) return true;
            const age = calculateAgeFromDob(value);
            return age !== null && age >= 18 && age <= 100;
        },
        "Age must be between 18 and 100 years."
    );
}

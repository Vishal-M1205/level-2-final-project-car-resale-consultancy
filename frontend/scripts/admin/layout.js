$(document).ready(async function () {
    const auth = requireRole(["ADMIN"]);
    if (!auth) return;

    $(".logout-btn").on("click", function () {
        clearAuthTokens();
        window.location.href = "../../index.html";
    });

    try {
        const res = await authFetch(API_ENDPOINTS.USERS.ME);
        if (res.ok) {
            const me = await res.json();
            if ($("#adminUserName").length) {
                $("#adminUserName").text(me.name || me.email);
            }
        }
    } catch {
        // authFetch handles expired sessions
    }
});

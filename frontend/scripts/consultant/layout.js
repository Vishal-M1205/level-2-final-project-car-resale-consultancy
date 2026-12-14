$(document).ready(async function () {
    const auth = requireRole(["CONSULTANT"]);
    if (!auth) return;

    $(".logout-btn").on("click", async function () {
        const result = await Swal.fire({
            icon: "question",
            title: "Log out?",
            text: "Are you sure you want to end your session?",
            showCancelButton: true,
            confirmButtonColor: "#1a365d",
            confirmButtonText: "Yes, logout",
        });
        if (!result.isConfirmed) return;

        clearAuthTokens();
        window.location.href = "../../index.html";
    });

    try {
        const res = await authFetch(API_ENDPOINTS.USERS.ME);
        if (res.ok) {
            const me = await res.json();
            if ($("#consultantUserName").length) {
                $("#consultantUserName").text(me.name || me.email);
            }
        }
    } catch {
        // authFetch handles expired sessions
    }
});

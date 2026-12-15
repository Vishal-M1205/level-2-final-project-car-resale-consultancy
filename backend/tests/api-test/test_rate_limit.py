from app.core.rate_limiter import limiter


def test_login_rate_limit_moving_window(client):
    limiter.reset()
    limiter.enabled = True
    try:
        for _ in range(5):
            res = client.post(
                "/api/auth/login",
                data={"username": "nobody@example.com", "password": "WrongPassword@1"},
            )
            assert res.status_code == 404

        blocked = client.post(
            "/api/auth/login",
            data={"username": "nobody@example.com", "password": "WrongPassword@1"},
        )
        assert blocked.status_code == 429
        assert "Rate limit exceeded" in blocked.json()["detail"]
    finally:
        limiter.reset()
        limiter.enabled = False


def test_limiter_uses_moving_window_strategy():
    assert limiter._strategy == "moving-window"

from unittest.mock import AsyncMock, MagicMock

import httpx
import pytest

from app.core.config import config
from app.exceptions.email_exception import EmailException
from app.services.email_service import EmailService


@pytest.fixture(autouse=True)
def mock_mailjet():
    # Override root conftest autouse fixture so EmailService.send_mail runs directly
    yield


@pytest.mark.asyncio
async def test_send_mail_retries_on_timeout_and_succeeds(monkeypatch):
    monkeypatch.setattr("app.services.email_service.asyncio.sleep", AsyncMock())
    monkeypatch.setattr(config, "max_retries", 3)

    ok_response = MagicMock()
    ok_response.status_code = 200

    mock_client = AsyncMock()
    mock_client.post.side_effect = [
        httpx.ReadTimeout("timed out"),
        ok_response,
    ]

    service = EmailService(mock_client)
    await service.send_mail({"Messages": []})

    assert mock_client.post.call_count == 2


@pytest.mark.asyncio
async def test_send_mail_raises_after_exhausting_timeout_retries(monkeypatch):
    monkeypatch.setattr("app.services.email_service.asyncio.sleep", AsyncMock())
    monkeypatch.setattr(config, "max_retries", 3)

    mock_client = AsyncMock()
    mock_client.post.side_effect = httpx.ReadTimeout("timed out")

    service = EmailService(mock_client)
    with pytest.raises(EmailException) as exc_info:
        await service.send_mail({"Messages": []})

    assert "timeout error" in str(exc_info.value.detail).lower()
    assert mock_client.post.call_count == 3

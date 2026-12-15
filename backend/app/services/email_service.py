import asyncio
import logging
import random

import httpx

from app.core.config import config
from app.exceptions.email_exception import EmailException

logger = logging.getLogger(__name__)


class EmailService:
    def __init__(self, client: httpx.AsyncClient):
        self.client = client

    def _compute_backoff(self, attempt: int, retry_after: str | None = None) -> float:
        if retry_after:
            try:
                return float(retry_after)
            except (ValueError, TypeError):
                pass
        delay = min(config.base_delay * (2**attempt), config.max_delay)
        return delay + random.uniform(0, 1)

    async def send_mail(self, payload: dict):
        for attempt in range(config.max_retries):
            try:
                response = await self.client.post("https://api.mailjet.com/v3.1/send", json=payload)
                if response.status_code == 200:
                    break
                elif response.status_code in [429, 500, 501, 502]:
                    if attempt == config.max_retries - 1:
                        response.raise_for_status()
                    delay = self._compute_backoff(attempt, response.headers.get("retry_after"))
                    await asyncio.sleep(delay)
                    continue
                response.raise_for_status()
            except httpx.TimeoutException as error:
                if attempt == config.max_retries - 1:
                    raise EmailException(f"Timeout Error in MailJet Email Service : {error}")
                await asyncio.sleep(self._compute_backoff(attempt))
                continue

            except httpx.HTTPStatusError as error:
                raise EmailException(
                    f"HTTP Error in MailJet Email Service : Status Code - {error.response.status_code} : Text {error.response.text}"
                )

    async def send_mail_safe(self, payload: dict) -> None:
        """Send email in background without propagating network/API failures."""
        try:
            await self.send_mail(payload)
        except Exception as exc:
            logger.warning("Background email dispatch failed: %s", exc)

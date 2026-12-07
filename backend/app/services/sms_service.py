"""MSG91 SMS gateway adapter for emergency SOS alerts.

Real delivery requires an active MSG91 account, approved Indian DLT sender ID
and content template. No credentials are stored in source control.
"""
from __future__ import annotations

import json
import logging
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from app.core.config import settings

logger = logging.getLogger(__name__)
MSG91_FLOW_URL = "https://control.msg91.com/api/v5/flow"


def sms_gateway_ready() -> bool:
    return bool(
        settings.msg91_auth_key
        and settings.msg91_sos_template_id
        and settings.public_api_base_url
    )


def normalize_indian_mobile(phone: str) -> str:
    """Return an international-format number accepted by MSG91."""
    digits = "".join(ch for ch in phone if ch.isdigit())
    if len(digits) == 10:
        return "91" + digits
    if len(digits) == 12 and digits.startswith("91"):
        return digits
    if 11 <= len(digits) <= 15:
        return digits
    raise ValueError("Contact phone number must include a valid country code.")


def send_sos_sms(*, phone: str, sos_public_id: str, acknowledgement_url: str, client_id: str) -> tuple[str, str | None, str | None]:
    """Send an SOS SMS or simulate it in demo mode.

    Returns (status, provider_request_id, error). In demo mode no network
    request is made and the caller records the message as simulated, never sent.
    """
    try:
        normalize_indian_mobile(phone)
    except ValueError as exc:
        return "failed", None, str(exc)

    if settings.sms_mode == "demo":
        logger.info(
            "DEMO SMS prepared for %s: SOS %s (acknowledgement link generated)",
            "****" + "".join(ch for ch in phone if ch.isdigit())[-4:],
            sos_public_id,
        )
        return "simulated", None, None

    if not sms_gateway_ready():
        return "not_configured", None, "MSG91 credentials, approved template, or public API URL are not configured."

    try:
        mobile = normalize_indian_mobile(phone)
    except ValueError as exc:
        return "failed", None, str(exc)
    payload = {
        "template_id": settings.msg91_sos_template_id,
        "short_url": "0",
        "realTimeResponse": "1",
        "recipients": [{
            "mobiles": mobile,
            "VAR1": sos_public_id,
            "VAR2": acknowledgement_url,
            "clientId": client_id,
        }],
    }
    request = Request(
        MSG91_FLOW_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "accept": "application/json",
            "authkey": settings.msg91_auth_key or "",
            "content-type": "application/json",
        },
        method="POST",
    )
    try:
        with urlopen(request, timeout=8) as response:
            body = response.read().decode("utf-8", errors="replace")
            data = json.loads(body) if body else {}
        request_id = data.get("message") or data.get("requestId")
        if isinstance(data.get("data"), dict):
            request_id = request_id or data["data"].get("requestId")
        if data.get("type") == "success" or data.get("status") == "success" or request_id:
            return "accepted", str(request_id) if request_id else None, None
        return "failed", None, str(data.get("message") or data.get("errors") or "MSG91 rejected the SMS request")[:500]
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:500]
        logger.warning("MSG91 HTTP error %s: %s", exc.code, detail)
        return "failed", None, f"MSG91 HTTP {exc.code}: {detail}"
    except (URLError, TimeoutError, ValueError, json.JSONDecodeError) as exc:
        logger.warning("MSG91 SMS submission failed: %s", exc)
        return "failed", None, str(exc)[:500]
    except Exception as exc:  # keep SOS creation available if provider is down
        logger.exception("Unexpected MSG91 SMS error")
        return "failed", None, str(exc)[:500]

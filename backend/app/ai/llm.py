"""Optional LLM fallback for complaint classification.

The platform works fully offline with the local rule-based classifier. When an
OpenAI-compatible endpoint is configured (``LLM_PROVIDER`` + ``LLM_API_KEY``),
the classifier may ask it for a second opinion, but only when local confidence
is low. Secrets are read from settings and never logged or returned to clients.
"""

from __future__ import annotations

import json

from app.ai.taxonomy import categories_for
from app.core.config import settings

_PROVIDER_VALUES = {"openai", "openai_compatible", "compatible", "custom", "ollama"}


def llm_available() -> bool:
    provider = (settings.llm_provider or "none").strip().lower()
    if provider in {"", "none", "disabled", "off"}:
        return False
    if provider not in _PROVIDER_VALUES:
        return False
    if provider == "ollama":
        # Local Ollama typically ignores the key; still require a base URL.
        return bool((settings.llm_base_url or "").strip())
    return bool((settings.llm_api_key or "").strip())


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def llm_status() -> dict:
    """Secret-free status summary for the AI status endpoint."""
    provider = (settings.llm_provider or "none").strip().lower()
    return {
        "available": llm_available(),
        "provider": provider,
        "model": settings.llm_model if provider not in {"", "none"} else None,
        "min_rule_confidence": settings.llm_min_rule_confidence,
    }


def classify_with_llm(
    *,
    service_type: str,
    description: str,
    issue_type: str | None = None,
    has_image: bool = False,
    vision: dict | None = None,
) -> dict | None:
    """Return an LLM classification, or ``None`` when unavailable/failed.

    Any network, parsing, or validation error is swallowed so the caller can
    simply keep the rule-based result.
    """
    if not llm_available():
        return None

    candidates = categories_for(service_type)
    allowed = {
        item["code"]: item
        for item in candidates
    }
    if not allowed:
        return None

    try:
        import httpx
    except Exception:  # pragma: no cover - dependency is normal
        return None

    category_lines = "\n".join(
        f"- {item['code']}: {item['name']} (default severity {item['default_severity']})"
        for item in candidates
    )
    vision_note = ""
    if vision:
        signals = ", ".join(vision.get("signals") or [])
        vision_note = (
            f"\nImage evidence summary: {vision.get('summary', 'not available')}"
            f"\nImage signals: {signals or 'none'}"
        )

    prompt = (
        "You classify civic complaints for a smart-city platform. "
        "Choose exactly one category code from the list and estimate severity.\n"
        f"Service type: {service_type}\n"
        f"Citizen issue type: {issue_type or 'not selected'}\n"
        f"Complaint text: {description.strip()}\n"
        f"Photograph attached: {'yes' if has_image else 'no'}"
        f"{vision_note}\n\n"
        f"Allowed categories:\n{category_lines}\n\n"
        "Respond with a JSON object only, using these keys: "
        '{"category_code": "...", "severity": 1-5, "confidence": 0-1, '
        '"explanation": "one short sentence"}.'
    )

    base_url = (settings.llm_base_url or "").strip().rstrip("/")
    if not base_url:
        return None
    endpoint = f"{base_url}/chat/completions"

    headers = {"Content-Type": "application/json"}
    api_key = (settings.llm_api_key or "").strip()
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    body = {
        "model": settings.llm_model,
        "temperature": 0.0,
        "messages": [
            {
                "role": "system",
                "content": "You are a careful civic complaint triage assistant. Reply with JSON only.",
            },
            {"role": "user", "content": prompt},
        ],
        "response_format": {"type": "json_object"},
    }

    try:
        with httpx.Client(timeout=float(settings.llm_timeout_seconds)) as client:
            response = client.post(endpoint, headers=headers, json=body)
            response.raise_for_status()
            payload = response.json()
        content = payload["choices"][0]["message"]["content"]
        if isinstance(content, str):
            data = json.loads(content)
        else:  # pragma: no cover - defensive
            data = content
    except Exception:
        return None

    if not isinstance(data, dict):
        return None
    code = str(data.get("category_code", "")).strip()
    if code not in allowed:
        return None

    category = allowed[code]
    try:
        severity = int(data.get("severity", category["default_severity"]))
    except (TypeError, ValueError):
        severity = int(category["default_severity"])
    severity = int(_clamp(severity, 1, 5))

    try:
        confidence = float(data.get("confidence", 0.7))
    except (TypeError, ValueError):
        confidence = 0.7
    # Keep LLM confidence in a believable range; it is a suggestion, not proof.
    confidence = round(_clamp(confidence, 0.35, 0.97), 2)

    explanation = str(data.get("explanation") or "").strip()
    if not explanation:
        explanation = (
            f"Optional LLM fallback selected '{category['name']}' for this complaint."
        )

    return {
        "category_code": category["code"],
        "category_name": category["name"],
        "issue_type": category["name"],
        "severity": severity,
        "confidence": confidence,
        "explanation": (
            f"{explanation} (LLM fallback; verify before final assignment.)"
        ),
        "matched_keywords": [],
        "provider": "llm",
        "model_name": settings.llm_model,
        "has_image": has_image,
        "vision": vision,
    }

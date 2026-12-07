"""Hybrid complaint classifier.

The local rule-based classifier is always available and is the default. When an
optional LLM is configured *and* local confidence is low, the classifier asks it
for a second opinion. Image evidence from the vision service can nudge the
confidence and is included in the explanation, but it never silently overrides
the selected category.
"""

from __future__ import annotations

from app.ai.llm import classify_with_llm
from app.ai.priority import URGENCY_TERMS
from app.ai.taxonomy import categories_for
from app.core.config import settings


NEGATIVE_SEVERITY_TERMS = {"minor", "cosmetic", "small", "slight", "not urgent"}


def _match_score(category: dict, text: str) -> tuple[int, list[str]]:
    matches = [keyword for keyword in category["keywords"] if keyword in text]
    return len(matches), matches


def _vision_signals(vision: dict | None) -> list[str]:
    if not vision:
        return []
    signals = vision.get("signals") or []
    # Keep the record compact and free of duplicates.
    seen: set[str] = set()
    cleaned: list[str] = []
    for signal in signals:
        text = str(signal).strip().lower()
        if text and text not in seen:
            seen.add(text)
            cleaned.append(text)
    return cleaned


def classify_complaint(
    *,
    service_type: str,
    description: str,
    issue_type: str | None = None,
    has_image: bool = False,
    vision: dict | None = None,
) -> dict:
    text = (description or "").lower()
    issue_text = (issue_type or "").lower().strip()
    candidates = categories_for(service_type)

    best_category = candidates[0]
    best_hits = -1
    best_matches: list[str] = []

    for category in candidates:
        hits, matches = _match_score(category, text)
        if issue_text:
            if issue_text == category["name"].lower() or issue_text == category["code"].lower():
                hits += 10
            elif any(keyword in issue_text for keyword in category["keywords"]):
                hits += 4
        if hits > best_hits:
            best_category = category
            best_hits = hits
            best_matches = matches

    severity = int(best_category["default_severity"])
    lowered = text
    urgency_matches = sorted(term for term in URGENCY_TERMS if term in lowered)
    if urgency_matches:
        severity = min(5, severity + 1)
    if any(term in lowered for term in NEGATIVE_SEVERITY_TERMS):
        severity = max(1, severity - 1)
    if best_category["code"] == "SF-HARASSMENT":
        severity = 5

    signals = _vision_signals(vision)
    vision_detected = bool(
        vision
        and vision.get("detection", {}).get("available")
        and vision.get("detection", {}).get("detections")
    )

    hit_count = max(0, best_hits)
    confidence = 0.35 + min(0.45, hit_count * 0.09)
    if issue_text and issue_text in {
        best_category["name"].lower(),
        best_category["code"].lower(),
    }:
        confidence += 0.15
    if has_image:
        confidence += 0.02
    if vision_detected:
        confidence += 0.04
    confidence = round(min(0.96, confidence), 2)

    if hit_count <= 0 and not issue_text:
        explanation = (
            f"No strong keyword signal was found, so the {service_type} default "
            f"category '{best_category['name']}' is suggested. An officer should review it."
        )
    else:
        matched = ", ".join(best_matches[:4]) or (issue_type or "selected issue type")
        explanation = (
            f"Matched {service_type} category '{best_category['name']}' using signals: "
            f"{matched}. Severity {severity}/5 was inferred from the text and category baseline."
        )
    if signals:
        explanation = f"{explanation} Image signals: {', '.join(signals[:4])}."

    result = {
        "category_code": best_category["code"],
        "category_name": best_category["name"],
        "issue_type": best_category["name"],
        "severity": severity,
        "confidence": confidence,
        "explanation": explanation,
        "matched_keywords": best_matches,
        "provider": "rule_based",
        "model_name": "urbanos-keyword-v1",
        "has_image": has_image,
    }

    # Optional second opinion, only when the local rules are genuinely unsure.
    if confidence < float(settings.llm_min_rule_confidence):
        llm_result = classify_with_llm(
            service_type=service_type,
            description=description,
            issue_type=issue_type,
            has_image=has_image,
            vision=vision,
        )
        if llm_result is not None:
            return llm_result

    return result

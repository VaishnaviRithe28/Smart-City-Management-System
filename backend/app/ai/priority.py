"""Transparent weighted priority scoring.

This is intentionally explainable: every factor that contributes to the score
is returned to the API and shown in the admin AI view.
"""

from app.core.enums import Priority, ServiceType


SERVICE_WEIGHTS = {
    ServiceType.SAFETY.value: 18,
    ServiceType.STREET_LIGHT.value: 8,
    ServiceType.PARKING.value: 5,
    ServiceType.GARDEN.value: 4,
    ServiceType.GENERAL.value: 2,
}

URGENCY_TERMS = {
    "urgent",
    "danger",
    "dangerous",
    "hazard",
    "hazardous",
    "injury",
    "injured",
    "child",
    "children",
    "school",
    "hospital",
    "emergency",
    "exposed",
    "live wire",
}


def priority_from_score(score: int) -> Priority:
    if score >= 85:
        return Priority.CRITICAL
    if score >= 65:
        return Priority.HIGH
    if score >= 35:
        return Priority.MEDIUM
    return Priority.LOW


def calculate_priority(
    *,
    severity: int,
    service_type: str,
    has_image: bool = False,
    previous_complaints: int = 0,
    age_hours: float = 0.0,
    description: str = "",
    safety_relevant: bool = False,
) -> dict:
    severity = max(1, min(5, int(severity)))
    severity_points = severity * 12
    service_points = SERVICE_WEIGHTS.get(service_type, 2)
    evidence_points = 8 if has_image else 0
    recurrence_points = min(15, max(0, previous_complaints) * 3)
    age_points = min(20, max(0.0, age_hours) / 6.0)

    lowered = (description or "").lower()
    urgency_matches = sorted(term for term in URGENCY_TERMS if term in lowered)
    urgency_points = min(10, len(urgency_matches) * 4)
    safety_points = 10 if safety_relevant else 0

    raw = (
        severity_points
        + service_points
        + evidence_points
        + recurrence_points
        + age_points
        + urgency_points
        + safety_points
    )
    score = int(max(0, min(100, round(raw))))
    priority = priority_from_score(score)

    return {
        "score": score,
        "priority": priority.value,
        "factors": {
            "severity": severity,
            "severity_points": severity_points,
            "service_type": service_type,
            "service_points": service_points,
            "has_image": has_image,
            "evidence_points": evidence_points,
            "previous_complaints": previous_complaints,
            "recurrence_points": recurrence_points,
            "age_hours": round(age_hours, 2),
            "age_points": round(age_points, 2),
            "urgency_terms": urgency_matches,
            "urgency_points": urgency_points,
            "safety_relevant": safety_relevant,
            "safety_points": safety_points,
            "total": score,
        },
    }

"""AI service status and prediction history endpoints.

The status endpoint is secret-free so the frontend can tell the user whether
optional vision or LLM features are configured. Prediction history is admin
only and never contains safety-report private data.
"""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.ai.llm import llm_status
from app.ai.vision import vision_status
from app.api.deps import get_current_active_user, get_db
from app.core.rbac import require_admin
from app.models.complaint import AIPrediction, Complaint
from app.models.user import User
from app.schemas.analytics import AIPredictionListOut


router = APIRouter(prefix="/ai", tags=["ai"])


@router.get("/status", summary="Availability of optional AI services")
def ai_status(_: User = Depends(get_current_active_user)) -> dict:
    return {
        "vision": vision_status(),
        "llm": llm_status(),
    }


@router.get(
    "/predictions",
    response_model=AIPredictionListOut,
    summary="List AI prediction history (admin only)",
)
def list_predictions(
    provider: str | None = Query(default=None, max_length=40),
    complaint_id: int | None = Query(default=None, ge=1),
    page: int = Query(default=1, ge=1),
    size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    filters = []
    if provider:
        filters.append(AIPrediction.provider == provider)
    if complaint_id is not None:
        filters.append(AIPrediction.complaint_id == complaint_id)

    base = select(AIPrediction)
    if filters:
        base = base.where(*filters)

    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    rows = list(
        db.scalars(
            base.options(selectinload(AIPrediction.complaint))
            .order_by(AIPrediction.created_at.desc(), AIPrediction.id.desc())
            .offset((page - 1) * size)
            .limit(size)
        ).all()
    )

    return {
        "items": [
            {
                "id": row.id,
                "complaint_id": row.complaint_id,
                "complaint_public_id": (
                    row.complaint.public_id if row.complaint else None
                ),
                "complaint_title": row.complaint.title if row.complaint else None,
                "provider": row.provider,
                "model_name": row.model_name,
                "predicted_category": row.predicted_category,
                "predicted_issue_type": row.predicted_issue_type,
                "severity": row.severity,
                "suggested_priority": row.suggested_priority,
                "confidence": row.confidence,
                "explanation": row.explanation,
                "created_at": row.created_at,
            }
            for row in rows
        ],
        "total": total,
        "page": page,
        "size": size,
    }

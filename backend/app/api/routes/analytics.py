"""Admin analytics overview.

Aggregates are read-only and never expose exact safety-report or SOS
coordinates. Women Safety figures are counts only.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.rbac import require_admin
from app.models.user import User
from app.schemas.analytics import AnalyticsOverviewOut
from app.services import analytics_service


router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get(
    "/overview",
    response_model=AnalyticsOverviewOut,
    summary="Aggregate analytics for the admin command center",
)
def overview(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    return analytics_service.overview(db)

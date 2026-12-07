from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.enums import ComplaintStatus, Priority, ServiceType
from app.core.rbac import require_admin_or_officer
from app.models.user import User
from app.schemas.gis import GisOverviewOut
from app.services import gis_service


router = APIRouter(prefix="/gis", tags=["gis"])


@router.get(
    "/overview",
    response_model=GisOverviewOut,
    summary="Privacy-safe GIS overview of civic assets and complaints",
)
def gis_overview(
    service_type: ServiceType | None = Query(default=None),
    status: ComplaintStatus | None = Query(default=None),
    priority: Priority | None = Query(default=None),
    ward_id: int | None = Query(default=None, ge=1),
    layers: str | None = Query(default=None, max_length=200),
    db: Session = Depends(get_db),
    user: User = Depends(require_admin_or_officer),
) -> dict:
    selected = None
    if layers:
        selected = [item.strip() for item in layers.split(",") if item.strip()]
    return gis_service.overview(
        db,
        user,
        service_type=service_type.value if service_type else None,
        status=status.value if status else None,
        priority=priority.value if priority else None,
        ward_id=ward_id,
        layers=selected,
    )

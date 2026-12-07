from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_user, get_db
from app.core.config import settings
from app.core.errors import AppError
from app.core.rbac import require_admin, require_admin_or_officer
from app.models.user import User
from app.schemas.parking import (
    ParkingImageAnalysisOut,
    ParkingObservationCreateIn,
    ParkingObservationOut,
    ParkingOccupancyIn,
    ParkingZoneCreateIn,
    ParkingZoneListOut,
    ParkingZoneOut,
    ParkingZoneUpdateIn,
)
from app.services import parking_service
from app.services.storage_service import validate_image


router = APIRouter(prefix="/parking", tags=["parking"])


@router.get("/zones", response_model=ParkingZoneListOut, summary="Parking zones and live occupancy")
def list_zones(
    search: str | None = Query(default=None, max_length=120),
    only_available: bool = Query(default=False),
    active_only: bool = Query(default=True),
    latitude: float | None = Query(default=None, ge=-90, le=90),
    longitude: float | None = Query(default=None, ge=-180, le=180),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_active_user),
) -> dict:
    return parking_service.list_zones(
        db,
        search=search,
        only_available=only_available,
        active_only=active_only,
        latitude=latitude,
        longitude=longitude,
    )


@router.post(
    "/zones",
    response_model=ParkingZoneOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a parking zone (admin)",
)
def create_zone(
    payload: ParkingZoneCreateIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
) -> dict:
    return parking_service.create_zone(db, user.id, payload)


@router.get(
    "/zones/{zone_id}", response_model=ParkingZoneOut, summary="Parking zone detail"
)
def get_zone(
    zone_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_active_user),
) -> dict:
    return parking_service.serialize_zone(parking_service.get_zone(db, zone_id))


@router.patch(
    "/zones/{zone_id}",
    response_model=ParkingZoneOut,
    summary="Update a parking zone (admin)",
)
def update_zone(
    zone_id: int,
    payload: ParkingZoneUpdateIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
) -> dict:
    return parking_service.update_zone(db, user.id, zone_id, payload)


@router.patch(
    "/zones/{zone_id}/occupancy",
    response_model=ParkingZoneOut,
    summary="Record live occupancy for a zone",
)
def update_occupancy(
    zone_id: int,
    payload: ParkingOccupancyIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin_or_officer),
) -> dict:
    return parking_service.update_occupancy(db, user.id, zone_id, payload)


@router.get(
    "/zones/{zone_id}/observations",
    response_model=list[ParkingObservationOut],
    summary="Recent occupancy observations for a zone",
)
def list_observations(
    zone_id: int,
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_officer),
) -> list[dict]:
    return parking_service.list_observations(db, zone_id, limit)


@router.post(
    "/zones/{zone_id}/observations",
    response_model=ParkingObservationOut,
    status_code=status.HTTP_201_CREATED,
    summary="Record a camera/manual observation and update occupancy",
)
def create_observation(
    zone_id: int,
    payload: ParkingObservationCreateIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin_or_officer),
) -> dict:
    return parking_service.create_observation(db, user.id, zone_id, payload)


@router.post(
    "/zones/{zone_id}/analyze-image",
    response_model=ParkingImageAnalysisOut,
    summary="Analyse a parking photo and record detected vehicles when possible",
)
async def analyze_zone_image(
    zone_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_admin_or_officer),
) -> dict:
    data = await file.read()
    if not data:
        raise AppError(400, "An image file is required.")
    if len(data) > settings.max_upload_size_mb * 1024 * 1024:
        raise AppError(
            400,
            f"The image is larger than the {settings.max_upload_size_mb} MB limit.",
        )
    validate_image(data, file.content_type)
    return parking_service.analyze_image(db, user.id, zone_id, data)

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_user, get_db
from app.core.rbac import require_admin
from app.models.user import User
from app.schemas.assets import (
    CivicAssetListOut,
    CivicAssetOut,
    CivicAssetUpdateIn,
    GardenListOut,
    GardenOut,
    GardenUpdateIn,
    StreetLightListOut,
    StreetLightOut,
    StreetLightUpdateIn,
)
from app.services import asset_service


router = APIRouter(prefix="/assets", tags=["assets"])


@router.get(
    "/street-lights",
    response_model=StreetLightListOut,
    summary="Street light inventory",
)
def list_street_lights(
    status: str | None = Query(
        default=None, pattern="^(working|faulty|maintenance|retired)$"
    ),
    ward_id: int | None = Query(default=None, ge=1),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    size: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_active_user),
) -> dict:
    return asset_service.list_street_lights(
        db, status=status, ward_id=ward_id, search=search, page=page, size=size
    )


@router.get(
    "/street-lights/{street_light_id}",
    response_model=StreetLightOut,
    summary="Street light detail",
)
def get_street_light(
    street_light_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_active_user),
) -> dict:
    return asset_service.get_street_light_detail(db, street_light_id)


@router.patch(
    "/street-lights/{street_light_id}",
    response_model=StreetLightOut,
    summary="Update a street light (admin)",
)
def update_street_light(
    street_light_id: int,
    payload: StreetLightUpdateIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
) -> dict:
    return asset_service.update_street_light(
        db, user.id, street_light_id, payload
    )


@router.get("/gardens", response_model=GardenListOut, summary="Garden inventory")
def list_gardens(
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    size: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_active_user),
) -> dict:
    return asset_service.list_gardens(db, search=search, page=page, size=size)


@router.get(
    "/gardens/{garden_id}", response_model=GardenOut, summary="Garden detail"
)
def get_garden(
    garden_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_active_user),
) -> dict:
    return asset_service.get_garden(db, garden_id)


@router.patch(
    "/gardens/{garden_id}",
    response_model=GardenOut,
    summary="Update a garden (admin)",
)
def update_garden(
    garden_id: int,
    payload: GardenUpdateIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
) -> dict:
    return asset_service.update_garden(db, user.id, garden_id, payload)


@router.get("", response_model=CivicAssetListOut, summary="Civic asset inventory")
def list_civic_assets(
    asset_type: str | None = Query(default=None, max_length=30),
    condition: str | None = Query(
        default=None, pattern="^(good|fair|damaged|out_of_service)$"
    ),
    garden_id: int | None = Query(default=None, ge=1),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    size: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_active_user),
) -> dict:
    return asset_service.list_civic_assets(
        db,
        asset_type=asset_type,
        condition=condition,
        garden_id=garden_id,
        search=search,
        page=page,
        size=size,
    )


@router.get(
    "/{asset_id}", response_model=CivicAssetOut, summary="Civic asset detail"
)
def get_civic_asset(
    asset_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_active_user),
) -> dict:
    return asset_service.get_civic_asset(db, asset_id)


@router.patch(
    "/{asset_id}",
    response_model=CivicAssetOut,
    summary="Update a civic asset (admin)",
)
def update_civic_asset(
    asset_id: int,
    payload: CivicAssetUpdateIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
) -> dict:
    return asset_service.update_civic_asset(db, user.id, asset_id, payload)

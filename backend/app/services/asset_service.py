"""Civic asset directory: street lights, gardens, and park assets."""

from __future__ import annotations

from geoalchemy2.shape import from_shape, to_shape
from shapely.geometry import Point
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models.assets import CivicAsset, Garden, StreetLight
from app.models.department import Department
from app.models.ward import Ward
from app.schemas.assets import (
    CivicAssetUpdateIn,
    GardenUpdateIn,
    StreetLightUpdateIn,
)
from app.services.audit_service import record_audit


def _lat_lon(geometry) -> tuple[float | None, float | None]:
    if geometry is None:
        return None, None
    try:
        point = to_shape(geometry)
    except Exception:  # pragma: no cover - defensive
        return None, None
    return float(point.y), float(point.x)


def _street_light_dict(row, ward_name, department_name) -> dict:
    latitude, longitude = _lat_lon(row.location)
    return {
        "id": row.id,
        "asset_code": row.asset_code,
        "pole_number": row.pole_number,
        "latitude": latitude,
        "longitude": longitude,
        "ward_id": row.ward_id,
        "ward_name": ward_name,
        "department_id": row.department_id,
        "department_name": department_name,
        "lamp_type": row.lamp_type,
        "status": row.status,
        "last_inspected_at": row.last_inspected_at,
        "is_demo": row.is_demo,
        "updated_at": row.updated_at,
    }


def list_street_lights(
    db: Session,
    *,
    status: str | None = None,
    ward_id: int | None = None,
    search: str | None = None,
    page: int = 1,
    size: int = 50,
) -> dict:
    query = (
        select(StreetLight, Ward.name, Department.name)
        .outerjoin(Ward, Ward.id == StreetLight.ward_id)
        .outerjoin(Department, Department.id == StreetLight.department_id)
    )
    if status:
        query = query.where(StreetLight.status == status)
    if ward_id:
        query = query.where(StreetLight.ward_id == ward_id)
    if search:
        pattern = f"%{search.strip().lower()}%"
        query = query.where(
            or_(
                func.lower(StreetLight.asset_code).like(pattern),
                func.lower(func.coalesce(StreetLight.pole_number, "")).like(pattern),
            )
        )

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.execute(
        query.order_by(StreetLight.asset_code.asc())
        .offset((page - 1) * size)
        .limit(size)
    ).all()
    return {
        "items": [_street_light_dict(row, ward, dept) for row, ward, dept in rows],
        "total": total,
        "page": page,
        "size": size,
    }


def get_street_light(db: Session, street_light_id: int) -> StreetLight:
    obj = db.get(StreetLight, street_light_id)
    if obj is None:
        raise AppError(404, "Street light not found.")
    return obj


def get_street_light_detail(db: Session, street_light_id: int) -> dict:
    row = db.execute(
        select(StreetLight, Ward.name, Department.name)
        .outerjoin(Ward, Ward.id == StreetLight.ward_id)
        .outerjoin(Department, Department.id == StreetLight.department_id)
        .where(StreetLight.id == street_light_id)
    ).one_or_none()
    if row is None:
        raise AppError(404, "Street light not found.")
    return _street_light_dict(*row)


def update_street_light(
    db: Session,
    actor_id: int,
    street_light_id: int,
    payload: StreetLightUpdateIn,
) -> dict:
    obj = get_street_light(db, street_light_id)
    changes = payload.model_dump(exclude_unset=True)
    latitude = changes.pop("latitude", None) if "latitude" in changes else None
    longitude = changes.pop("longitude", None) if "longitude" in changes else None
    audit_changes = dict(changes)
    if "latitude" in payload.model_fields_set or "longitude" in payload.model_fields_set:
        if latitude is None and longitude is None:
            obj.location = None
        elif latitude is None or longitude is None:
            raise AppError(400, "Provide both latitude and longitude to update a location.")
        else:
            obj.location = from_shape(Point(longitude, latitude), srid=4326)
        audit_changes["latitude"] = latitude
        audit_changes["longitude"] = longitude
    for key, value in changes.items():
        setattr(obj, key, value)
    record_audit(
        db,
        actor_user_id=actor_id,
        action="asset.street_light.update",
        entity_type="street_light",
        entity_id=obj.id,
        details=audit_changes,
    )
    db.commit()
    db.refresh(obj)
    row = db.execute(
        select(StreetLight, Ward.name, Department.name)
        .outerjoin(Ward, Ward.id == StreetLight.ward_id)
        .outerjoin(Department, Department.id == StreetLight.department_id)
        .where(StreetLight.id == obj.id)
    ).one()
    return _street_light_dict(*row)


def _garden_dict(garden: Garden, ward_name, department_name, asset_count: int) -> dict:
    latitude, longitude = _lat_lon(garden.location)
    return {
        "id": garden.id,
        "name": garden.name,
        "code": garden.code,
        "description": garden.description,
        "latitude": latitude,
        "longitude": longitude,
        "ward_id": garden.ward_id,
        "ward_name": ward_name,
        "department_id": garden.department_id,
        "department_name": department_name,
        "area_sqm": garden.area_sqm,
        "facilities": garden.facilities or {},
        "asset_count": asset_count,
        "is_demo": garden.is_demo,
    }


def list_gardens(
    db: Session,
    *,
    search: str | None = None,
    page: int = 1,
    size: int = 50,
) -> dict:
    query = (
        select(Garden, Ward.name, Department.name)
        .outerjoin(Ward, Ward.id == Garden.ward_id)
        .outerjoin(Department, Department.id == Garden.department_id)
    )
    if search:
        pattern = f"%{search.strip().lower()}%"
        query = query.where(
            or_(
                func.lower(Garden.name).like(pattern),
                func.lower(Garden.code).like(pattern),
            )
        )
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.execute(
        query.order_by(Garden.name.asc()).offset((page - 1) * size).limit(size)
    ).all()

    garden_ids = [row[0].id for row in rows]
    counts: dict[int, int] = {}
    if garden_ids:
        counts = {
            garden_id: count
            for garden_id, count in db.execute(
                select(CivicAsset.garden_id, func.count())
                .where(CivicAsset.garden_id.in_(garden_ids))
                .group_by(CivicAsset.garden_id)
            ).all()
        }
    return {
        "items": [
            _garden_dict(garden, ward, dept, counts.get(garden.id, 0))
            for garden, ward, dept in rows
        ],
        "total": total,
        "page": page,
        "size": size,
    }


def get_garden(db: Session, garden_id: int) -> dict:
    row = db.execute(
        select(Garden, Ward.name, Department.name)
        .outerjoin(Ward, Ward.id == Garden.ward_id)
        .outerjoin(Department, Department.id == Garden.department_id)
        .where(Garden.id == garden_id)
    ).one_or_none()
    if row is None:
        raise AppError(404, "Garden not found.")
    garden, ward, dept = row
    asset_count = (
        db.scalar(
            select(func.count())
            .select_from(CivicAsset)
            .where(CivicAsset.garden_id == garden.id)
        )
        or 0
    )
    return _garden_dict(garden, ward, dept, asset_count)


def get_civic_asset(db: Session, asset_id: int) -> dict:
    row = db.execute(
        select(CivicAsset, Ward.name, Department.name, Garden.name)
        .outerjoin(Ward, Ward.id == CivicAsset.ward_id)
        .outerjoin(Department, Department.id == CivicAsset.department_id)
        .outerjoin(Garden, Garden.id == CivicAsset.garden_id)
        .where(CivicAsset.id == asset_id)
    ).one_or_none()
    if row is None:
        raise AppError(404, "Civic asset not found.")
    return _civic_asset_dict(*row)


def update_garden(
    db: Session, actor_id: int, garden_id: int, payload: GardenUpdateIn
) -> dict:
    garden = db.get(Garden, garden_id)
    if garden is None:
        raise AppError(404, "Garden not found.")
    changes = payload.model_dump(exclude_unset=True)
    latitude = changes.pop("latitude", None) if "latitude" in changes else None
    longitude = changes.pop("longitude", None) if "longitude" in changes else None
    audit_changes = dict(changes)
    if "latitude" in payload.model_fields_set or "longitude" in payload.model_fields_set:
        if latitude is None and longitude is None:
            garden.location = None
        elif latitude is None or longitude is None:
            raise AppError(400, "Provide both latitude and longitude to update a location.")
        else:
            garden.location = from_shape(Point(longitude, latitude), srid=4326)
        audit_changes["latitude"] = latitude
        audit_changes["longitude"] = longitude
    for key, value in changes.items():
        setattr(garden, key, value)
    record_audit(
        db,
        actor_user_id=actor_id,
        action="asset.garden.update",
        entity_type="garden",
        entity_id=garden.id,
        details=audit_changes,
    )
    db.commit()
    db.refresh(garden)
    row = db.execute(
        select(Garden, Ward.name, Department.name)
        .outerjoin(Ward, Ward.id == Garden.ward_id)
        .outerjoin(Department, Department.id == Garden.department_id)
        .where(Garden.id == garden.id)
    ).one()
    asset_count = (
        db.scalar(
            select(func.count())
            .select_from(CivicAsset)
            .where(CivicAsset.garden_id == garden.id)
        )
        or 0
    )
    return _garden_dict(*row, asset_count)


def _civic_asset_dict(asset, ward_name, department_name, garden_name) -> dict:
    latitude, longitude = _lat_lon(asset.location)
    return {
        "id": asset.id,
        "name": asset.name,
        "code": asset.code,
        "asset_type": asset.asset_type,
        "description": asset.description,
        "latitude": latitude,
        "longitude": longitude,
        "ward_id": asset.ward_id,
        "ward_name": ward_name,
        "department_id": asset.department_id,
        "department_name": department_name,
        "garden_id": asset.garden_id,
        "garden_name": garden_name,
        "condition": asset.condition,
        "is_demo": asset.is_demo,
    }


def list_civic_assets(
    db: Session,
    *,
    asset_type: str | None = None,
    condition: str | None = None,
    garden_id: int | None = None,
    search: str | None = None,
    page: int = 1,
    size: int = 50,
) -> dict:
    query = (
        select(CivicAsset, Ward.name, Department.name, Garden.name)
        .outerjoin(Ward, Ward.id == CivicAsset.ward_id)
        .outerjoin(Department, Department.id == CivicAsset.department_id)
        .outerjoin(Garden, Garden.id == CivicAsset.garden_id)
    )
    if asset_type:
        query = query.where(CivicAsset.asset_type == asset_type)
    if condition:
        query = query.where(CivicAsset.condition == condition)
    if garden_id:
        query = query.where(CivicAsset.garden_id == garden_id)
    if search:
        pattern = f"%{search.strip().lower()}%"
        query = query.where(
            or_(
                func.lower(CivicAsset.name).like(pattern),
                func.lower(CivicAsset.code).like(pattern),
            )
        )
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.execute(
        query.order_by(CivicAsset.name.asc()).offset((page - 1) * size).limit(size)
    ).all()
    return {
        "items": [_civic_asset_dict(*row) for row in rows],
        "total": total,
        "page": page,
        "size": size,
    }


def update_civic_asset(
    db: Session, actor_id: int, asset_id: int, payload: CivicAssetUpdateIn
) -> dict:
    asset = db.get(CivicAsset, asset_id)
    if asset is None:
        raise AppError(404, "Civic asset not found.")
    changes = payload.model_dump(exclude_unset=True)
    for key, value in changes.items():
        setattr(asset, key, value)
    record_audit(
        db,
        actor_user_id=actor_id,
        action="asset.civic.update",
        entity_type="civic_asset",
        entity_id=asset.id,
        details=changes,
    )
    db.commit()
    db.refresh(asset)
    row = db.execute(
        select(CivicAsset, Ward.name, Department.name, Garden.name)
        .outerjoin(Ward, Ward.id == CivicAsset.ward_id)
        .outerjoin(Department, Department.id == CivicAsset.department_id)
        .outerjoin(Garden, Garden.id == CivicAsset.garden_id)
        .where(CivicAsset.id == asset.id)
    ).one()
    return _civic_asset_dict(*row)

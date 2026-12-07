"""Parking zones, live occupancy, and observation history."""

from __future__ import annotations

import math
from datetime import datetime, timezone

from geoalchemy2.shape import from_shape, to_shape
from shapely.geometry import Point
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.ai.vision import analyze_parking_image
from app.core.errors import AppError
from app.models.assets import ParkingObservation, ParkingZone
from app.schemas.parking import (
    ParkingObservationCreateIn,
    ParkingOccupancyIn,
    ParkingZoneCreateIn,
    ParkingZoneUpdateIn,
)
from app.services.audit_service import record_audit


def _point(latitude: float | None, longitude: float | None):
    if latitude is None or longitude is None:
        return None
    return from_shape(Point(longitude, latitude), srid=4326)


def _lat_lon(geometry) -> tuple[float | None, float | None]:
    if geometry is None:
        return None, None
    try:
        point = to_shape(geometry)
    except Exception:  # pragma: no cover - defensive
        return None, None
    return float(point.y), float(point.x)


def _haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    )
    return 2 * radius * math.asin(min(1.0, math.sqrt(a)))


def serialize_zone(zone: ParkingZone, distance_m: float | None = None) -> dict:
    latitude, longitude = _lat_lon(zone.location)
    capacity = max(zone.capacity, 0)
    occupied = max(min(zone.occupied_spaces, capacity), 0) if capacity else 0
    available = max(capacity - occupied, 0)
    rate = round((occupied / capacity) * 100, 1) if capacity else 0.0
    return {
        "id": zone.id,
        "name": zone.name,
        "code": zone.code,
        "address": zone.address,
        "latitude": latitude,
        "longitude": longitude,
        "capacity": capacity,
        "occupied_spaces": occupied,
        "available_spaces": available,
        "occupancy_rate": rate,
        "data_source": zone.data_source,
        "hourly_rate": zone.hourly_rate,
        "last_updated_at": zone.last_updated_at,
        "is_active": zone.is_active,
        "is_demo": zone.is_demo,
        "distance_m": round(distance_m, 1) if distance_m is not None else None,
    }


def list_zones(
    db: Session,
    *,
    search: str | None = None,
    only_available: bool = False,
    active_only: bool = True,
    latitude: float | None = None,
    longitude: float | None = None,
) -> dict:
    query = select(ParkingZone)
    if active_only:
        query = query.where(ParkingZone.is_active.is_(True))
    if search:
        pattern = f"%{search.strip().lower()}%"
        query = query.where(
            or_(
                func.lower(ParkingZone.name).like(pattern),
                func.lower(ParkingZone.code).like(pattern),
                func.lower(func.coalesce(ParkingZone.address, "")).like(pattern),
            )
        )
    zones = list(db.scalars(query.order_by(ParkingZone.name.asc())).all())

    rows: list[dict] = []
    for zone in zones:
        zone_lat, zone_lng = _lat_lon(zone.location)
        distance = None
        if (
            latitude is not None
            and longitude is not None
            and zone_lat is not None
            and zone_lng is not None
        ):
            distance = _haversine_m(latitude, longitude, zone_lat, zone_lng)
        item = serialize_zone(zone, distance)
        if only_available and item["available_spaces"] <= 0:
            continue
        rows.append(item)

    if latitude is not None and longitude is not None:
        rows.sort(
            key=lambda item: item["distance_m"]
            if item["distance_m"] is not None
            else float("inf")
        )
    return {"items": rows, "total": len(rows)}


def get_zone(db: Session, zone_id: int) -> ParkingZone:
    zone = db.get(ParkingZone, zone_id)
    if zone is None:
        raise AppError(404, "Parking zone not found.")
    return zone


def _refresh_timestamp(zone: ParkingZone) -> None:
    zone.last_updated_at = datetime.now(timezone.utc)


def update_occupancy(
    db: Session,
    actor_id: int,
    zone_id: int,
    payload: ParkingOccupancyIn,
) -> dict:
    zone = get_zone(db, zone_id)
    if payload.occupied_spaces > zone.capacity:
        raise AppError(
            400,
            f"Occupied spaces cannot exceed the zone capacity of {zone.capacity}.",
        )
    zone.occupied_spaces = payload.occupied_spaces
    zone.data_source = payload.data_source
    zone.is_demo = False
    _refresh_timestamp(zone)
    db.add(
        ParkingObservation(
            zone_id=zone.id,
            detected_vehicles=(
                payload.detected_vehicles
                if payload.detected_vehicles is not None
                else payload.occupied_spaces
            ),
            occupancy_estimate=(
                round(payload.occupied_spaces / zone.capacity, 4)
                if zone.capacity
                else 0.0
            ),
            source=payload.data_source,
            notes=payload.notes,
        )
    )
    record_audit(
        db,
        actor_user_id=actor_id,
        action="parking.occupancy.update",
        entity_type="parking_zone",
        entity_id=zone.id,
        details={"occupied_spaces": payload.occupied_spaces, "source": payload.data_source},
    )
    db.commit()
    db.refresh(zone)
    return serialize_zone(zone)


def create_observation(
    db: Session,
    actor_id: int,
    zone_id: int,
    payload: ParkingObservationCreateIn,
) -> dict:
    zone = get_zone(db, zone_id)
    occupancy = payload.occupancy_estimate
    if occupancy is None:
        occupancy = (
            min(payload.detected_vehicles / zone.capacity, 1.0)
            if zone.capacity
            else 0.0
        )
    observation = ParkingObservation(
        zone_id=zone.id,
        detected_vehicles=payload.detected_vehicles,
        occupancy_estimate=round(occupancy, 4),
        source=payload.source,
        notes=payload.notes,
    )
    db.add(observation)
    zone.occupied_spaces = min(
        round(occupancy * zone.capacity), zone.capacity
    )
    zone.data_source = payload.source
    zone.is_demo = False
    _refresh_timestamp(zone)
    record_audit(
        db,
        actor_user_id=actor_id,
        action="parking.observation.create",
        entity_type="parking_zone",
        entity_id=zone.id,
        details={
            "detected_vehicles": payload.detected_vehicles,
            "occupancy_estimate": observation.occupancy_estimate,
            "source": payload.source,
        },
    )
    db.commit()
    db.refresh(observation)
    return {
        "id": observation.id,
        "zone_id": observation.zone_id,
        "detected_vehicles": observation.detected_vehicles,
        "occupancy_estimate": observation.occupancy_estimate,
        "source": observation.source,
        "notes": observation.notes,
        "created_at": observation.created_at,
    }


def list_observations(db: Session, zone_id: int, limit: int = 20) -> list[dict]:
    get_zone(db, zone_id)
    rows = db.scalars(
        select(ParkingObservation)
        .where(ParkingObservation.zone_id == zone_id)
        .order_by(ParkingObservation.created_at.desc(), ParkingObservation.id.desc())
        .limit(limit)
    ).all()
    return [
        {
            "id": row.id,
            "zone_id": row.zone_id,
            "detected_vehicles": row.detected_vehicles,
            "occupancy_estimate": row.occupancy_estimate,
            "source": row.source,
            "notes": row.notes,
            "created_at": row.created_at,
        }
        for row in rows
    ]


def create_zone(db: Session, actor_id: int, payload: ParkingZoneCreateIn) -> dict:
    existing = db.scalar(select(ParkingZone).where(ParkingZone.code == payload.code))
    if existing is not None:
        raise AppError(409, "A parking zone with that code already exists.")
    if payload.occupied_spaces > payload.capacity:
        raise AppError(400, "Occupied spaces cannot exceed capacity.")
    zone = ParkingZone(
        name=payload.name,
        code=payload.code.upper(),
        address=payload.address,
        location=_point(payload.latitude, payload.longitude),
        capacity=payload.capacity,
        occupied_spaces=payload.occupied_spaces,
        data_source=payload.data_source,
        hourly_rate=payload.hourly_rate,
        last_updated_at=datetime.now(timezone.utc),
        is_active=True,
        is_demo=False,
    )
    db.add(zone)
    record_audit(
        db,
        actor_user_id=actor_id,
        action="parking.zone.create",
        entity_type="parking_zone",
        entity_id=None,
        details={"code": zone.code, "capacity": zone.capacity},
    )
    db.commit()
    db.refresh(zone)
    return serialize_zone(zone)


def update_zone(
    db: Session, actor_id: int, zone_id: int, payload: ParkingZoneUpdateIn
) -> dict:
    zone = get_zone(db, zone_id)
    changes = payload.model_dump(exclude_unset=True)
    latitude = changes.pop("latitude", None)
    longitude = changes.pop("longitude", None)
    if latitude is not None and longitude is not None:
        zone.location = _point(latitude, longitude)
    if "capacity" in changes:
        new_capacity = changes["capacity"]
        if new_capacity is not None and zone.occupied_spaces > new_capacity:
            raise AppError(
                400,
                "Capacity cannot be lower than the current occupied spaces.",
            )
    for key, value in changes.items():
        setattr(zone, key, value)
    _refresh_timestamp(zone)
    record_audit(
        db,
        actor_user_id=actor_id,
        action="parking.zone.update",
        entity_type="parking_zone",
        entity_id=zone.id,
        details={k: str(v) for k, v in changes.items()},
    )
    db.commit()
    db.refresh(zone)
    return serialize_zone(zone)


def analyze_image(db: Session, actor_id: int, zone_id: int, data: bytes) -> dict:
    """Analyse a parking photo and, when a model is available, record it.

    Without a configured local YOLO model the endpoint still returns useful
    quality information and an explicit ``available: false`` status instead of
    failing.
    """
    zone = get_zone(db, zone_id)
    analysis = analyze_parking_image(data)

    result = {
        "zone_id": zone.id,
        "zone_name": zone.name,
        "capacity": zone.capacity,
        "available": analysis["available"],
        "status": analysis["status"],
        "reason": analysis.get("reason"),
        "model_name": analysis.get("model_name"),
        "detected_vehicles": analysis["detected_vehicles"],
        "vehicle_counts": analysis.get("vehicle_counts", {}),
        "detections": analysis.get("detections", []),
        "quality": analysis.get("quality", {}),
        "summary": analysis.get("summary", ""),
        "applied": False,
        "observation": None,
    }

    if analysis["available"]:
        detected = max(0, min(analysis["detected_vehicles"], zone.capacity))
        observation = create_observation(
            db,
            actor_id,
            zone.id,
            ParkingObservationCreateIn(
                detected_vehicles=detected,
                source="computer_vision",
                notes="Applied from AI parking photo analysis.",
            ),
        )
        db.refresh(zone)
        result["applied"] = True
        result["detected_vehicles"] = detected
        result["observation"] = observation

    result["zone"] = serialize_zone(zone)
    return result

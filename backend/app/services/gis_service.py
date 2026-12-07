"""Read-only GIS overview for the unified city map.

Privacy rules:

* Women Safety reports and SOS events are never included. They live in a
  separate, tightly scoped workflow and must not leak exact coordinates onto a
  general city map.
* Officers only receive complaint locations for tasks assigned to them. Admins
  receive all civic complaint locations.
* Only civic assets, parking, and civic complaints are returned.
"""

from __future__ import annotations

from datetime import datetime, timezone

from geoalchemy2.shape import to_shape
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.assets import CivicAsset, Garden, ParkingZone, StreetLight
from app.models.complaint import Complaint
from app.models.officer import Officer
from app.models.user import User
from app.models.ward import Ward

DEFAULT_CENTER = {"latitude": 19.0213, "longitude": 72.8566}
MAX_ROWS_PER_LAYER = 1000

LAYER_META = [
    ("street_lights", "Street lights", "amber"),
    ("gardens", "Gardens", "teal"),
    ("parking", "Parking zones", "blue"),
    ("assets", "Civic assets", "slate"),
    ("complaints", "Complaints", "rose"),
    ("wards", "Ward boundaries", "blue"),
]

LIGHT_TONES = {
    "working": "teal",
    "faulty": "rose",
    "maintenance": "amber",
    "retired": "slate",
}
CONDITION_TONES = {
    "good": "teal",
    "fair": "blue",
    "needs_repair": "amber",
    "damaged": "rose",
    "missing": "slate",
}
PRIORITY_TONES = {
    "low": "teal",
    "medium": "blue",
    "high": "amber",
    "critical": "rose",
}


def _lat_lon(geometry) -> tuple[float | None, float | None]:
    if geometry is None:
        return None, None
    try:
        point = to_shape(geometry)
    except Exception:  # pragma: no cover - defensive
        return None, None
    return float(point.y), float(point.x)


def _occupancy(zone: ParkingZone) -> tuple[int, float]:
    capacity = max(zone.capacity, 0)
    occupied = max(min(zone.occupied_spaces, capacity), 0) if capacity else 0
    available = max(capacity - occupied, 0)
    rate = round((occupied / capacity) * 100, 1) if capacity else 0.0
    return available, rate


def _occupancy_tone(rate: float) -> str:
    if rate >= 85:
        return "rose"
    if rate >= 60:
        return "amber"
    return "teal"


def _ward_rings(geometry) -> list[list[list[float]]]:
    if geometry is None:
        return []
    try:
        shape = to_shape(geometry)
    except Exception:  # pragma: no cover - defensive
        return []

    polygons = []
    if shape.geom_type == "MultiPolygon":
        polygons = list(shape.geoms)
    elif shape.geom_type == "Polygon":
        polygons = [shape]

    rings: list[list[list[float]]] = []
    for polygon in polygons:
        coords = list(polygon.exterior.coords)
        # Shapely coords are (longitude, latitude); Leaflet wants [lat, lng].
        rings.append([[round(float(lat), 6), round(float(lng), 6)] for lng, lat in coords])
    return rings


def _feature(
    *,
    feature_id: str,
    layer: str,
    title: str,
    latitude: float,
    longitude: float,
    tone: str,
    subtitle: str | None = None,
    detail: str | None = None,
    status: str | None = None,
    is_demo: bool = False,
) -> dict:
    return {
        "id": feature_id,
        "layer": layer,
        "title": title,
        "subtitle": subtitle,
        "detail": detail,
        "latitude": latitude,
        "longitude": longitude,
        "tone": tone,
        "status": status,
        "is_demo": is_demo,
    }


def _complaint_rows(
    db: Session,
    user: User,
    *,
    service_type: str | None,
    status: str | None,
    priority: str | None,
    ward_id: int | None,
) -> list[Complaint]:
    stmt = select(Complaint).where(Complaint.location.isnot(None))
    if user.role != "admin":
        officer = db.scalar(select(Officer).where(Officer.user_id == user.id))
        if officer is None:
            return []
        # Officers only see complaint locations for their own assigned tasks.
        stmt = stmt.where(Complaint.assigned_officer_id == officer.id)
    if service_type:
        stmt = stmt.where(Complaint.service_type == service_type)
    if status:
        stmt = stmt.where(Complaint.status == status)
    if priority:
        stmt = stmt.where(Complaint.priority == priority)
    if ward_id:
        stmt = stmt.where(Complaint.ward_id == ward_id)
    stmt = stmt.order_by(Complaint.created_at.desc()).limit(MAX_ROWS_PER_LAYER)
    return list(db.scalars(stmt).all())


def _count(items: list, key: str) -> dict[str, int]:
    counts: dict[str, int] = {}
    for item in items:
        if isinstance(item, dict):
            value = item.get(key)
        else:
            value = getattr(item, key, None)
        text = str(value or "unknown")
        counts[text] = counts.get(text, 0) + 1
    return counts


def overview(
    db: Session,
    user: User,
    *,
    service_type: str | None = None,
    status: str | None = None,
    priority: str | None = None,
    ward_id: int | None = None,
    layers: list[str] | None = None,
) -> dict:
    selected = set(layers) if layers else None
    notices: list[str] = []

    def wanted(key: str) -> bool:
        return selected is None or key in selected

    feature_counts = {key: 0 for key, _, _ in LAYER_META}
    features: list[dict] = []

    def add(item: dict) -> None:
        feature_counts[item["layer"]] = feature_counts.get(item["layer"], 0) + 1
        if wanted(item["layer"]):
            features.append(item)

    # Street lights ---------------------------------------------------------
    stmt = select(StreetLight).order_by(StreetLight.asset_code)
    if ward_id:
        stmt = stmt.where(StreetLight.ward_id == ward_id)
    for row in db.scalars(stmt.limit(MAX_ROWS_PER_LAYER)).all():
        latitude, longitude = _lat_lon(row.location)
        if latitude is None or longitude is None:
            continue
        add(
            _feature(
                feature_id=f"sl-{row.id}",
                layer="street_lights",
                title=row.asset_code,
                subtitle=row.pole_number or "No pole number",
                detail=f"{row.lamp_type or 'Unknown lamp'} · {row.status}",
                latitude=latitude,
                longitude=longitude,
                tone=LIGHT_TONES.get(row.status, "slate"),
                status=row.status,
                is_demo=row.is_demo,
            )
        )

    # Gardens ---------------------------------------------------------------
    stmt = select(Garden).order_by(Garden.name)
    if ward_id:
        stmt = stmt.where(Garden.ward_id == ward_id)
    for row in db.scalars(stmt.limit(MAX_ROWS_PER_LAYER)).all():
        latitude, longitude = _lat_lon(row.location)
        if latitude is None or longitude is None:
            continue
        area = f"{int(row.area_sqm):,} sqm" if row.area_sqm else "Area not recorded"
        add(
            _feature(
                feature_id=f"gd-{row.id}",
                layer="gardens",
                title=row.name,
                subtitle=row.code,
                detail=area,
                latitude=latitude,
                longitude=longitude,
                tone="teal",
                status="active",
                is_demo=row.is_demo,
            )
        )

    # Parking ---------------------------------------------------------------
    stmt = select(ParkingZone).where(ParkingZone.is_active.is_(True))
    if ward_id:
        ward = db.get(Ward, ward_id)
        if ward is None or ward.geom is None:
            stmt = stmt.where(ParkingZone.id == -1)
        else:
            stmt = stmt.where(
                ParkingZone.location.isnot(None),
                func.ST_Within(ParkingZone.location, ward.geom),
            )
    for row in db.scalars(stmt.order_by(ParkingZone.name).limit(MAX_ROWS_PER_LAYER)).all():
        latitude, longitude = _lat_lon(row.location)
        if latitude is None or longitude is None:
            continue
        available, rate = _occupancy(row)
        add(
            _feature(
                feature_id=f"pk-{row.id}",
                layer="parking",
                title=row.name,
                subtitle=f"{available} of {row.capacity} spaces free",
                detail=f"{rate}% occupied · {row.data_source.replace('_', ' ')}",
                latitude=latitude,
                longitude=longitude,
                tone=_occupancy_tone(rate),
                status="active",
                is_demo=row.is_demo,
            )
        )

    # Civic assets ----------------------------------------------------------
    stmt = select(CivicAsset).order_by(CivicAsset.name)
    if ward_id:
        stmt = stmt.where(CivicAsset.ward_id == ward_id)
    for row in db.scalars(stmt.limit(MAX_ROWS_PER_LAYER)).all():
        latitude, longitude = _lat_lon(row.location)
        if latitude is None or longitude is None:
            continue
        add(
            _feature(
                feature_id=f"ast-{row.id}",
                layer="assets",
                title=row.name,
                subtitle=row.asset_type.replace("_", " "),
                detail=f"Condition: {row.condition.replace('_', ' ')}",
                latitude=latitude,
                longitude=longitude,
                tone=CONDITION_TONES.get(row.condition, "slate"),
                status=row.condition,
                is_demo=row.is_demo,
            )
        )

    # Civic complaints ------------------------------------------------------
    complaints = _complaint_rows(
        db,
        user,
        service_type=service_type,
        status=status,
        priority=priority,
        ward_id=ward_id,
    )
    for row in complaints:
        latitude, longitude = _lat_lon(row.location)
        if latitude is None or longitude is None:
            continue
        add(
            _feature(
                feature_id=f"cmp-{row.id}",
                layer="complaints",
                title=row.title,
                subtitle=f"{row.public_id} · {row.service_type.replace('_', ' ')}",
                detail=(
                    f"{row.status.replace('_', ' ')} · "
                    f"{row.priority} priority"
                ),
                latitude=latitude,
                longitude=longitude,
                tone=PRIORITY_TONES.get(row.priority, "blue"),
                status=row.status,
                is_demo=row.is_demo,
            )
        )

    if user.role != "admin":
        notices.append(
            "Complaint markers are limited to tasks assigned to you."
        )
    notices.append(
        "Women Safety reports and SOS events are excluded from the city map by privacy policy."
    )

    # Ward boundaries -------------------------------------------------------
    wards = []
    for ward in db.scalars(select(Ward).order_by(Ward.name)).all():
        wards.append(
            {
                "id": ward.id,
                "name": ward.name,
                "code": ward.code,
                "rings": _ward_rings(ward.geom),
            }
        )

    if features:
        center = {
            "latitude": round(
                sum(item["latitude"] for item in features) / len(features), 6
            ),
            "longitude": round(
                sum(item["longitude"] for item in features) / len(features), 6
            ),
        }
    else:
        center = dict(DEFAULT_CENTER)

    layer_summaries = [
        {
            "key": key,
            "label": label,
            "count": feature_counts.get(key, 0) if key != "wards" else len(wards),
            "tone": tone,
        }
        for key, label, tone in LAYER_META
    ]

    return {
        "generated_at": datetime.now(timezone.utc),
        "center": center,
        "features": features,
        "layers": layer_summaries,
        "wards": wards,
        "complaint_summary": {
            "visible": len(complaints),
            "by_status": _count(complaints, "status"),
            "by_priority": _count(complaints, "priority"),
            "by_service_type": _count(complaints, "service_type"),
        },
        "notices": notices,
    }

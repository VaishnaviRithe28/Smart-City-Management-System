"""Idempotent development seed data.

All records created here are clearly marked as demo data. Do not run this in a
production database.
"""

from datetime import datetime, timedelta, timezone

from geoalchemy2.shape import from_shape
from shapely.geometry import MultiPolygon, Point, Polygon
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from app.ai.taxonomy import CATEGORY_DEFINITIONS
from app.core.config import settings
from app.core.enums import ComplaintStatus, Priority, ServiceType
from app.core.security import hash_password
from app.models.assets import CivicAsset, Garden, ParkingZone, StreetLight
from app.models.citizen import Citizen
from app.models.complaint import (
    AIPrediction,
    Assignment,
    Complaint,
    ComplaintCategory,
    ComplaintStatusHistory,
)
from app.models.department import Department
from app.models.officer import Officer
from app.models.user import User as UserModel
from app.models.ward import Ward
from app.schemas.auth import UserRole


DEMO_DEPARTMENTS = [
    ("Street Light Maintenance", "DEMO-SL", "DEMO DATA - street lighting maintenance"),
    ("Parks and Gardens", "DEMO-GD", "DEMO DATA - garden and park maintenance"),
    ("Parking Management", "DEMO-PK", "DEMO DATA - parking zone operations"),
    ("Women Safety Cell", "DEMO-WS", "DEMO DATA - safety incident review"),
    ("General Civic Services", "DEMO-GN", "DEMO DATA - unclassified civic requests"),
]

DEMO_WARDS = [
    ("Demo Central Ward", "DEMO-W01"),
    ("Demo North Ward", "DEMO-W02"),
    ("Demo South Ward", "DEMO-W03"),
    ("Demo East Ward", "DEMO-W04"),
    ("Demo West Ward", "DEMO-W05"),
]

DEMO_OFFICERS = [
    {
        "email": "officer.lights@urbanos.dev",
        "username": "demo.officer",
        "full_name": "Demo Street Light Officer",
        "code": "DEMO-OFF-001",
        "department": "DEMO-SL",
        "skills": {"street_light": True, "general": True},
        "point": (74.320, 31.480),
    },
    {
        "email": "officer.gardens@urbanos.dev",
        "username": "demo.gardens",
        "full_name": "Demo Gardens Officer",
        "code": "DEMO-OFF-002",
        "department": "DEMO-GD",
        "skills": {"garden": True, "general": True},
        "point": (74.355, 31.488),
    },
    {
        "email": "officer.parking@urbanos.dev",
        "username": "demo.parking",
        "full_name": "Demo Parking Officer",
        "code": "DEMO-OFF-003",
        "department": "DEMO-PK",
        "skills": {"parking": True, "general": True},
        "point": (74.392, 31.500),
    },
    {
        "email": "officer.safety@urbanos.dev",
        "username": "demo.safety",
        "full_name": "Demo Safety Officer",
        "code": "DEMO-OFF-004",
        "department": "DEMO-WS",
        "skills": {"safety": True, "general": True},
        "point": (74.340, 31.505),
    },
    {
        "email": "officer.general@urbanos.dev",
        "username": "demo.general",
        "full_name": "Demo General Services Officer",
        "code": "DEMO-OFF-005",
        "department": "DEMO-GN",
        "skills": {"general": True},
        "point": (74.375, 31.472),
    },
]

DEMO_GARDENS = [
    ("Demo Rose Garden", "DEMO-GD-01", 74.332, 31.492, 12400.0),
    ("Demo Community Park", "DEMO-GD-02", 74.362, 31.501, 8600.0),
    ("Demo Riverside Garden", "DEMO-GD-03", 74.399, 31.478, 5300.0),
]

DEMO_STREET_LIGHTS = [
    ("DEMO-SL-0001", "P-1001", 74.312, 31.472, "LED", "working"),
    ("DEMO-SL-0002", "P-1002", 74.318, 31.476, "LED", "faulty"),
    ("DEMO-SL-0003", "P-1003", 74.325, 31.482, "LED", "working"),
    ("DEMO-SL-0004", "P-1004", 74.331, 31.488, "Sodium", "working"),
    ("DEMO-SL-0005", "P-1005", 74.352, 31.486, "LED", "faulty"),
    ("DEMO-SL-0006", "P-1006", 74.358, 31.492, "LED", "working"),
    ("DEMO-SL-0007", "P-1007", 74.391, 31.497, "Sodium", "working"),
    ("DEMO-SL-0008", "P-1008", 74.402, 31.482, "LED", "working"),
]

DEMO_PARKING_ZONES = [
    ("Demo Central Plaza Parking", "DEMO-PK-01", "Demo plaza, central ward", 74.330, 31.486, 120, 78, 40.0),
    ("Demo Mall Basement Parking", "DEMO-PK-02", "Demo mall, north ward", 74.360, 31.496, 200, 150, 60.0),
    ("Demo Station Parking", "DEMO-PK-03", "Demo transport hub, south ward", 74.394, 31.501, 80, 22, 30.0),
    ("Demo Garden Lot", "DEMO-PK-04", "Near Demo Rose Garden", 74.335, 31.494, 40, 6, 20.0),
]

DEMO_CIVIC_ASSETS = [
    ("Demo Bench 01", "DEMO-AST-001", "bench", "DEMO-GD-01", 74.333, 31.493, "good"),
    ("Demo Playground Swing", "DEMO-AST-002", "playground", "DEMO-GD-02", 74.363, 31.502, "damaged"),
    ("Demo Bench 02", "DEMO-AST-003", "bench", "DEMO-GD-02", 74.361, 31.500, "good"),
    ("Demo Fountain", "DEMO-AST-004", "other", "DEMO-GD-01", 74.331, 31.491, "fair"),
]


def _ward_geometry(index: int) -> MultiPolygon:
    # Synthetic demo ward polygons around Matunga, Mumbai (not official ward boundaries).
    if index == 0:
        # Seeded civic demo assets are assigned to this synthetic demo ward.
        x0, y0, width, height = 72.80, 18.99, 0.11, 0.06
    else:
        x0 = 72.92 + (index - 1) * 0.025
        y0 = 18.99 + ((index - 1) // 2) * 0.065
        width, height = 0.022, 0.055
    polygon = Polygon(
        [
            (x0, y0),
            (x0 + width, y0),
            (x0 + width, y0 + height),
            (x0, y0 + height),
            (x0, y0),
        ]
    )
    return MultiPolygon([polygon])


def _point(lng: float, lat: float):
    """Convert legacy Lahore demo coordinates into synthetic Mumbai demo points.

    Only this development seed module uses this helper. Real records entered by
    administrators are stored exactly as supplied and are never transformed.
    """
    mumbai_lng = 72.8566 + (lng - 74.36) * 0.75
    mumbai_lat = 19.0213 + (lat - 31.49) * 0.75
    return from_shape(Point(mumbai_lng, mumbai_lat), srid=4326)


def _get_or_create_department(db: Session, name: str, code: str, description: str) -> Department:
    department = db.scalar(select(Department).where(Department.code == code))
    if department is not None:
        return department
    department = Department(name=name, code=code, description=description, is_active=True)
    db.add(department)
    db.flush()
    return department


def _get_or_create_ward(db: Session, name: str, code: str, index: int) -> Ward:
    ward = db.scalar(select(Ward).where(Ward.code == code))
    if ward is not None:
        ward.geom = from_shape(_ward_geometry(index), srid=4326)
        return ward
    ward = Ward(
        name=name,
        code=code,
        geom=from_shape(_ward_geometry(index), srid=4326),
    )
    db.add(ward)
    db.flush()
    return ward


def _get_or_create_user(
    db: Session,
    email: str,
    username: str,
    full_name: str,
    password: str,
    role: UserRole,
) -> UserModel:
    user = db.scalar(select(UserModel).where(UserModel.email == email))
    if user is not None:
        return user
    user = UserModel(
        email=email,
        username=username,
        full_name=full_name,
        hashed_password=hash_password(password),
        role=role.value,
        is_active=True,
        is_verified=True,
        must_change_password=True,
    )
    db.add(user)
    db.flush()
    return user


def _get_or_create_category(
    db: Session, definition: dict, departments: dict[str, Department]
) -> ComplaintCategory:
    category = db.scalar(
        select(ComplaintCategory).where(ComplaintCategory.code == definition["code"])
    )
    if category is not None:
        return category
    department = departments.get(definition["department_code"])
    category = ComplaintCategory(
        code=definition["code"],
        name=definition["name"],
        service_type=definition["service_type"],
        description=definition["description"],
        default_department_id=department.id if department else None,
        default_severity=definition["default_severity"],
        sla_hours=definition["sla_hours"],
        is_active=True,
    )
    db.add(category)
    db.flush()
    return category


def _get_or_create_officer(
    db: Session,
    departments: dict[str, Department],
    wards: list[Ward],
    spec: dict,
) -> Officer:
    user = _get_or_create_user(
        db,
        spec["email"],
        spec["username"],
        spec["full_name"],
        "Officer@12345",
        UserRole.OFFICER,
    )
    officer = db.scalar(select(Officer).where(Officer.user_id == user.id))
    lng, lat = spec["point"]
    if officer is not None:
        officer.last_known_location = _point(lng, lat)
        return officer
    if officer is None:
        officer = Officer(
            user_id=user.id,
            department_id=departments[spec["department"]].id,
            ward_id=wards[0].id if wards else None,
            employee_code=spec["code"],
            phone="+000000000000",
            skills=spec["skills"],
            is_available=True,
            max_active_assignments=8,
            last_known_location=_point(lng, lat),
        )
        db.add(officer)
        db.flush()
    return officer


def _seed_infrastructure(
    db: Session,
    departments: dict[str, Department],
    wards: list[Ward],
) -> None:
    for name, code, lng, lat, area in DEMO_GARDENS:
        existing = db.scalar(select(Garden).where(Garden.code == code))
        if existing is not None and existing.is_demo:
            existing.location = _point(lng, lat)
            existing.ward_id = wards[0].id if wards else None
        if existing is None:
            db.add(
                Garden(
                    name=name,
                    code=code,
                    description="DEMO DATA - seeded garden asset",
                    location=_point(lng, lat),
                    ward_id=wards[0].id if wards else None,
                    department_id=departments["DEMO-GD"].id,
                    area_sqm=area,
                    facilities={"benches": 8, "lights": 12, "playground": True},
                    is_demo=True,
                )
            )
    db.flush()

    for code, pole, lng, lat, lamp_type, status in DEMO_STREET_LIGHTS:
        existing = db.scalar(select(StreetLight).where(StreetLight.asset_code == code))
        if existing is not None and existing.is_demo:
            existing.location = _point(lng, lat)
            existing.ward_id = wards[0].id if wards else None
        if existing is None:
            db.add(
                StreetLight(
                    asset_code=code,
                    pole_number=pole,
                    location=_point(lng, lat),
                    ward_id=wards[0].id if wards else None,
                    department_id=departments["DEMO-SL"].id,
                    lamp_type=lamp_type,
                    status=status,
                    is_demo=True,
                )
            )

    for name, code, address, lng, lat, capacity, occupied, rate in DEMO_PARKING_ZONES:
        existing = db.scalar(select(ParkingZone).where(ParkingZone.code == code))
        if existing is not None and existing.is_demo:
            existing.location = _point(lng, lat)
        if existing is None:
            db.add(
                ParkingZone(
                    name=name,
                    code=code,
                    address=address,
                    location=_point(lng, lat),
                    capacity=capacity,
                    occupied_spaces=occupied,
                    data_source="demo",
                    hourly_rate=rate,
                    last_updated_at=datetime.now(timezone.utc),
                    is_active=True,
                    is_demo=True,
                )
            )

    gardens = {
        garden.code: garden
        for garden in db.scalars(select(Garden)).all()
    }
    for name, code, asset_type, garden_code, lng, lat, condition in DEMO_CIVIC_ASSETS:
        garden = gardens.get(garden_code)
        existing = db.scalar(select(CivicAsset).where(CivicAsset.code == code))
        if existing is not None and existing.is_demo:
            existing.location = _point(lng, lat)
            existing.ward_id = wards[0].id if wards else None
            existing.garden_id = garden.id if garden else None
        if existing is None:
            db.add(
                CivicAsset(
                    name=name,
                    asset_type=asset_type,
                    code=code,
                    description="DEMO DATA - seeded civic asset",
                    location=_point(lng, lat),
                    ward_id=wards[0].id if wards else None,
                    department_id=departments["DEMO-GD"].id,
                    garden_id=garden.id if garden else None,
                    condition=condition,
                    is_demo=True,
                )
            )


def _get_or_create_demo_complaint(
    db: Session,
    *,
    public_id: str,
    citizen: Citizen,
    category: ComplaintCategory,
    officer: Officer | None,
    title: str,
    description: str,
    address: str,
    lng: float,
    lat: float,
    priority: str,
    score: int,
    severity: int,
    timeline: list[str],
    hours_ago: int,
    resolution_notes: str | None = None,
) -> Complaint:
    existing = db.scalar(select(Complaint).where(Complaint.public_id == public_id))
    if existing is not None:
        if existing.is_demo:
            existing.location = _point(lng, lat)
        return existing

    base = datetime.now(timezone.utc) - timedelta(hours=hours_ago)
    final_status = timeline[-1]
    complaint = Complaint(
        public_id=public_id,
        citizen_id=citizen.id,
        created_by_user_id=citizen.user_id,
        category_id=category.id,
        service_type=category.service_type,
        issue_type=category.name,
        title=title,
        description=description,
        address=address,
        location=_point(lng, lat),
        status=final_status,
        priority=priority,
        priority_score=score,
        severity=severity,
        department_id=(
            officer.department_id
            if officer is not None
            else category.default_department_id
        ),
        ward_id=citizen.ward_id,
        assigned_officer_id=officer.id if officer is not None else None,
        sla_deadline=base + timedelta(hours=category.sla_hours),
        ai_summary=(
            "DEMO DATA - priority and category were generated by the rule-based "
            "classifier during seeding."
        ),
        is_demo=True,
        created_at=base,
        updated_at=base,
    )
    if ComplaintStatus.RESOLVED.value in timeline:
        complaint.resolved_at = base + timedelta(hours=6)
    if ComplaintStatus.CLOSED.value in timeline:
        complaint.closed_at = base + timedelta(hours=8)
    if resolution_notes:
        complaint.resolution_notes = resolution_notes

    db.add(complaint)
    db.flush()

    note_for = {
        ComplaintStatus.SUBMITTED.value: "DEMO complaint submitted through the citizen portal.",
        ComplaintStatus.AI_PROCESSING.value: "DEMO AI triage started.",
        ComplaintStatus.PENDING_ASSIGNMENT.value: "DEMO AI triage complete; awaiting assignment.",
        ComplaintStatus.ASSIGNED.value: "DEMO complaint assigned to a department officer.",
        ComplaintStatus.ACCEPTED.value: "DEMO officer accepted the task.",
        ComplaintStatus.IN_PROGRESS.value: "DEMO officer is working on the issue.",
        ComplaintStatus.VERIFICATION_PENDING.value: "DEMO completion evidence uploaded.",
        ComplaintStatus.RESOLVED.value: "DEMO work completed and marked resolved.",
        ComplaintStatus.CLOSED.value: "DEMO resolution verified and closed.",
    }
    previous: str | None = None
    for index, step in enumerate(timeline):
        db.add(
            ComplaintStatusHistory(
                complaint_id=complaint.id,
                from_status=previous,
                to_status=step,
                note=note_for.get(step, "DEMO status change."),
                actor_user_id=citizen.user_id if index == 0 else None,
                created_at=base + timedelta(minutes=30 * index),
            )
        )
        previous = step

    if officer is not None and ComplaintStatus.ASSIGNED.value in timeline:
        db.add(
            Assignment(
                complaint_id=complaint.id,
                officer_id=officer.id,
                status="accepted" if final_status != ComplaintStatus.ASSIGNED.value else "pending",
                note="DEMO assignment created during seeding.",
                responded_at=(
                    None
                    if final_status == ComplaintStatus.ASSIGNED.value
                    else base + timedelta(minutes=45)
                ),
            )
        )

    db.add(
        AIPrediction(
            complaint_id=complaint.id,
            provider="rule_based",
            model_name="urbanos-keyword-v1",
            predicted_category=category.name,
            predicted_issue_type=category.name,
            severity=severity,
            suggested_priority=priority,
            confidence=0.74,
            explanation="DEMO DATA - seeded AI prediction for dashboard demonstration.",
            raw={"demo": True},
        )
    )
    return complaint


def _seed_demo_complaints(
    db: Session,
    citizen: Citizen,
    categories: dict[str, ComplaintCategory],
    officers: dict[str, Officer],
) -> None:
    _get_or_create_demo_complaint(
        db,
        public_id="CMP-DEMO-0001",
        citizen=citizen,
        category=categories["SL-NOT-WORKING"],
        officer=None,
        title="DEMO - Street light not working near central market",
        description=(
            "DEMO DATA: The street light outside the central market has been off for "
            "two nights and the road is very dark. Please repair it."
        ),
        address="Demo central market road",
        lng=74.316,
        lat=31.476,
        priority=Priority.HIGH.value,
        score=74,
        severity=4,
        timeline=[
            ComplaintStatus.SUBMITTED.value,
            ComplaintStatus.AI_PROCESSING.value,
            ComplaintStatus.PENDING_ASSIGNMENT.value,
        ],
        hours_ago=9,
    )

    _get_or_create_demo_complaint(
        db,
        public_id="CMP-DEMO-0002",
        citizen=citizen,
        category=categories["GD-BENCH"],
        officer=officers["DEMO-GD"],
        title="DEMO - Broken bench in rose garden",
        description=(
            "DEMO DATA: A park bench has broken planks and exposed nails. Children "
            "play nearby, so it should be repaired soon."
        ),
        address="Demo Rose Garden",
        lng=74.333,
        lat=31.493,
        priority=Priority.MEDIUM.value,
        score=52,
        severity=3,
        timeline=[
            ComplaintStatus.SUBMITTED.value,
            ComplaintStatus.AI_PROCESSING.value,
            ComplaintStatus.PENDING_ASSIGNMENT.value,
            ComplaintStatus.ASSIGNED.value,
            ComplaintStatus.ACCEPTED.value,
        ],
        hours_ago=30,
    )

    _get_or_create_demo_complaint(
        db,
        public_id="CMP-DEMO-0003",
        citizen=citizen,
        category=categories["PK-ILLEGAL"],
        officer=officers["DEMO-PK"],
        title="DEMO - Vehicle blocking pedestrian crossing",
        description=(
            "DEMO DATA: A car is parked across the pedestrian crossing near the "
            "station, forcing people onto the road."
        ),
        address="Demo transport hub crossing",
        lng=74.394,
        lat=31.500,
        priority=Priority.MEDIUM.value,
        score=57,
        severity=3,
        timeline=[
            ComplaintStatus.SUBMITTED.value,
            ComplaintStatus.AI_PROCESSING.value,
            ComplaintStatus.PENDING_ASSIGNMENT.value,
            ComplaintStatus.ASSIGNED.value,
            ComplaintStatus.ACCEPTED.value,
            ComplaintStatus.IN_PROGRESS.value,
        ],
        hours_ago=40,
    )

    _get_or_create_demo_complaint(
        db,
        public_id="CMP-DEMO-0004",
        citizen=citizen,
        category=categories["SL-DAMAGED"],
        officer=officers["DEMO-SL"],
        title="DEMO - Damaged street light fitting",
        description=(
            "DEMO DATA: The cover of a street light is hanging loose after strong "
            "wind. It is resolved now."
        ),
        address="Demo north ward street",
        lng=74.356,
        lat=31.490,
        priority=Priority.HIGH.value,
        score=68,
        severity=4,
        timeline=[
            ComplaintStatus.SUBMITTED.value,
            ComplaintStatus.AI_PROCESSING.value,
            ComplaintStatus.PENDING_ASSIGNMENT.value,
            ComplaintStatus.ASSIGNED.value,
            ComplaintStatus.ACCEPTED.value,
            ComplaintStatus.IN_PROGRESS.value,
            ComplaintStatus.VERIFICATION_PENDING.value,
            ComplaintStatus.RESOLVED.value,
            ComplaintStatus.CLOSED.value,
        ],
        hours_ago=120,
        resolution_notes="DEMO DATA: fitting replaced and closure photographs verified.",
    )

    _get_or_create_demo_complaint(
        db,
        public_id="CMP-DEMO-0005",
        citizen=citizen,
        category=categories["GD-CLEANLINESS"],
        officer=None,
        title="DEMO - Overflowing bin in community park",
        description=(
            "DEMO DATA: The waste bin near the park entrance is overflowing and "
            "litter is spreading across the path."
        ),
        address="Demo Community Park entrance",
        lng=74.362,
        lat=31.501,
        priority=Priority.MEDIUM.value,
        score=47,
        severity=2,
        timeline=[
            ComplaintStatus.SUBMITTED.value,
            ComplaintStatus.AI_PROCESSING.value,
            ComplaintStatus.PENDING_ASSIGNMENT.value,
        ],
        hours_ago=16,
    )

    # Two deliberately unassigned civic complaints so the optimization demo has
    # a meaningful classical-vs-QAOA comparison out of the box.
    _get_or_create_demo_complaint(
        db,
        public_id="CMP-DEMO-0006",
        citizen=citizen,
        category=categories["SL-NOT-WORKING"],
        officer=None,
        title="DEMO - Dark street light near clinic",
        description=(
            "DEMO DATA: The street light outside the community clinic is not "
            "working and the footpath is completely dark at night."
        ),
        address="Demo clinic footpath",
        lng=74.338,
        lat=31.487,
        priority=Priority.HIGH.value,
        score=72,
        severity=4,
        timeline=[
            ComplaintStatus.SUBMITTED.value,
            ComplaintStatus.AI_PROCESSING.value,
            ComplaintStatus.PENDING_ASSIGNMENT.value,
        ],
        hours_ago=6,
    )

    _get_or_create_demo_complaint(
        db,
        public_id="CMP-DEMO-0007",
        citizen=citizen,
        category=categories["PK-ILLEGAL"],
        officer=None,
        title="DEMO - Parking blocking market entrance",
        description=(
            "DEMO DATA: Vehicles are parked across the market entrance and "
            "shoppers cannot pass safely."
        ),
        address="Demo market entrance",
        lng=74.352,
        lat=31.482,
        priority=Priority.MEDIUM.value,
        score=56,
        severity=3,
        timeline=[
            ComplaintStatus.SUBMITTED.value,
            ComplaintStatus.AI_PROCESSING.value,
            ComplaintStatus.PENDING_ASSIGNMENT.value,
        ],
        hours_ago=12,
    )


def seed_database(database_url: str | None = None) -> None:
    """Seed development departments, categories, assets, and role accounts."""
    engine = create_engine(database_url or settings.database_url, pool_pre_ping=True)
    local_session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    with local_session() as db:
        departments = {
            code: _get_or_create_department(db, name, code, description)
            for name, code, description in DEMO_DEPARTMENTS
        }
        wards = [
            _get_or_create_ward(db, name, code, index)
            for index, (name, code) in enumerate(DEMO_WARDS)
        ]
        categories = {
            definition["code"]: _get_or_create_category(db, definition, departments)
            for definition in CATEGORY_DEFINITIONS
        }

        _get_or_create_user(
            db,
            "admin@urbanos.dev",
            "demo.admin",
            "Demo Administrator",
            "Admin@12345",
            UserRole.ADMIN,
        )
        citizen_user = _get_or_create_user(
            db,
            "citizen@urbanos.dev",
            "demo.citizen",
            "Demo Citizen",
            "Citizen@12345",
            UserRole.CITIZEN,
        )

        officers = {
            spec["department"]: _get_or_create_officer(db, departments, wards, spec)
            for spec in DEMO_OFFICERS
        }

        citizen = db.scalar(select(Citizen).where(Citizen.user_id == citizen_user.id))
        if citizen is None:
            citizen = Citizen(
                user_id=citizen_user.id,
                ward_id=wards[0].id if wards else None,
                phone="+000000000000",
                address="Demo address - not for production use",
                receive_notifications=True,
            )
            db.add(citizen)
            db.flush()

        _seed_infrastructure(db, departments, wards)
        _seed_demo_complaints(db, citizen, categories, officers)

        db.commit()

        print("Development seed complete. All seeded records are labelled DEMO DATA.")
        print("Admin:   admin@urbanos.dev / Admin@12345")
        print("Officer: officer.lights@urbanos.dev / Officer@12345")
        print("Officer: officer.gardens@urbanos.dev / Officer@12345")
        print("Officer: officer.parking@urbanos.dev / Officer@12345")
        print("Officer: officer.safety@urbanos.dev / Officer@12345")
        print("Citizen: citizen@urbanos.dev / Citizen@12345")
        print("All seeded accounts require a password change before real deployment.")


if __name__ == "__main__":
    seed_database()

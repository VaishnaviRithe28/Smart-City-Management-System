import pytest
from geoalchemy2.shape import from_shape
from shapely.geometry import Point

from app.core.security import hash_password
from app.db.base import Base
from app.models.citizen import Citizen
from app.models.complaint import Complaint, ComplaintCategory
from app.models.department import Department
from app.models.officer import Officer
from app.models.safety import SOSEvent, SafetyReport
from app.models.user import User


PASSWORD = "Test@12345"


def _point(latitude: float, longitude: float):
    return from_shape(Point(longitude, latitude), srid=4326)


@pytest.fixture()
def optimization_data(db_session):
    for table in reversed(Base.metadata.sorted_tables):
        db_session.execute(table.delete())
    db_session.commit()

    lights = Department(name="Opt Street Lights", code="OPT-SL")
    parking = Department(name="Opt Parking", code="OPT-PK")
    safety = Department(name="Opt Safety Cell", code="DEMO-WS")
    db_session.add_all([lights, parking, safety])
    db_session.flush()

    db_session.add_all(
        [
            ComplaintCategory(
                code="OPT-SL-1",
                name="Street light fault",
                service_type="street_light",
                description="Test",
                default_department_id=lights.id,
                default_severity=4,
                sla_hours=48,
                is_active=True,
            ),
            ComplaintCategory(
                code="OPT-GD-1",
                name="Garden fault",
                service_type="garden",
                description="Test",
                default_department_id=parking.id,
                default_severity=3,
                sla_hours=72,
                is_active=True,
            ),
        ]
    )

    admin = User(
        email="opt.admin@example.com",
        username="opt.admin",
        full_name="Optimization Admin",
        hashed_password=hash_password(PASSWORD),
        role="admin",
        is_active=True,
        is_verified=True,
    )
    citizen = User(
        email="opt.citizen@example.com",
        username="opt.citizen",
        full_name="Optimization Citizen",
        hashed_password=hash_password(PASSWORD),
        role="citizen",
        is_active=True,
        is_verified=True,
    )
    lights_user = User(
        email="opt.lights@example.com",
        username="opt.lights",
        full_name="Lights Officer",
        hashed_password=hash_password(PASSWORD),
        role="officer",
        is_active=True,
        is_verified=True,
    )
    parking_user = User(
        email="opt.parking@example.com",
        username="opt.parking",
        full_name="Parking Officer",
        hashed_password=hash_password(PASSWORD),
        role="officer",
        is_active=True,
        is_verified=True,
    )
    safety_user = User(
        email="opt.safety@example.com",
        username="opt.safety",
        full_name="Safety Officer",
        hashed_password=hash_password(PASSWORD),
        role="officer",
        is_active=True,
        is_verified=True,
    )
    unavailable_user = User(
        email="opt.unavailable@example.com",
        username="opt.unavailable",
        full_name="Unavailable Officer",
        hashed_password=hash_password(PASSWORD),
        role="officer",
        is_active=True,
        is_verified=True,
    )
    db_session.add_all([admin, citizen, lights_user, parking_user, safety_user, unavailable_user])
    db_session.flush()

    city_citizen = Citizen(user_id=citizen.id)
    lights_officer = Officer(
        user_id=lights_user.id,
        department_id=lights.id,
        employee_code="OPT-OFF-SL",
        skills={"street_light": True},
        is_available=True,
        max_active_assignments=4,
        last_known_location=_point(31.48, 74.32),
    )
    parking_officer = Officer(
        user_id=parking_user.id,
        department_id=parking.id,
        employee_code="OPT-OFF-PK",
        skills={"parking": True},
        is_available=True,
        max_active_assignments=4,
        last_known_location=_point(31.49, 74.33),
    )
    safety_officer = Officer(
        user_id=safety_user.id,
        department_id=safety.id,
        employee_code="OPT-OFF-WS",
        skills={"safety": True},
        is_available=True,
        max_active_assignments=8,
        last_known_location=_point(31.50, 74.34),
    )
    unavailable_officer = Officer(
        user_id=unavailable_user.id,
        department_id=lights.id,
        employee_code="OPT-OFF-OFF",
        skills={"street_light": True},
        is_available=False,
        max_active_assignments=8,
    )
    db_session.add_all(
        [city_citizen, lights_officer, parking_officer, safety_officer, unavailable_officer]
    )
    db_session.flush()

    civic_lights = Complaint(
        public_id="OPT-CIVIC-SL",
        created_by_user_id=citizen.id,
        service_type="street_light",
        issue_type="Street light fault",
        title="Dark street light",
        description="Street light is not working.",
        address="Opt road",
        location=_point(31.482, 74.321),
        status="pending_assignment",
        priority="high",
        priority_score=82,
        severity=4,
        department_id=lights.id,
        category_id=None,
        is_demo=False,
    )
    civic_garden = Complaint(
        public_id="OPT-CIVIC-GD",
        created_by_user_id=citizen.id,
        service_type="garden",
        issue_type="Garden fault",
        title="Broken garden bench",
        description="A bench is broken.",
        address="Opt garden",
        location=_point(31.486, 74.331),
        status="pending_assignment",
        priority="medium",
        priority_score=55,
        severity=3,
        department_id=parking.id,
        category_id=None,
        is_demo=False,
    )
    safety_complaint = Complaint(
        public_id="OPT-SAFETY-1",
        created_by_user_id=citizen.id,
        service_type="safety",
        issue_type="Harassment",
        title="Safety concern",
        description="A private safety concern that must never enter optimization.",
        address="Private",
        location=_point(31.499, 74.399),
        status="pending_assignment",
        priority="critical",
        priority_score=99,
        severity=5,
        department_id=safety.id,
        category_id=None,
        is_demo=False,
    )
    db_session.add_all([civic_lights, civic_garden, safety_complaint])
    db_session.flush()

    db_session.add_all(
        [
            SafetyReport(
                public_id="OPT-SR-1",
                reporter_user_id=citizen.id,
                category="harassment",
                description="Private report",
                location=_point(31.499, 74.399),
                address="Private",
                status="reported",
                is_anonymous=False,
            ),
            SOSEvent(
                public_id="OPT-SOS-1",
                user_id=citizen.id,
                location=_point(31.499, 74.399),
                address="Private",
                status="active",
            ),
        ]
    )
    db_session.commit()

    return {
        "admin": admin,
        "citizen": citizen,
        "lights_officer": lights_officer,
        "parking_officer": parking_officer,
        "safety_officer": safety_officer,
        "unavailable_officer": unavailable_officer,
        "civic_lights": civic_lights,
        "civic_garden": civic_garden,
        "safety_complaint": safety_complaint,
    }


def _login(client, email: str) -> dict:
    response = client.post(
        "/api/auth/login", json={"email": email, "password": PASSWORD}
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_optimization_runs_classical_and_qaoa(client, optimization_data) -> None:
    admin = _login(client, "opt.admin@example.com")

    response = client.post(
        "/api/optimization/runs",
        headers=admin,
        json={"max_complaints": 10, "max_officers": 10, "include_qaoa": True},
    )
    assert response.status_code == 201, response.text
    body = response.json()

    assert body["status"] == "completed"
    assert body["algorithm"] == "both"
    assert body["completed_at"] is not None

    classical = body["classical_result"]
    assert classical["status"] == "ok"
    assert classical["assigned_count"] == 2

    assigned_complaints = {item["complaint_id"] for item in classical["assignments"]}
    assert assigned_complaints == {
        optimization_data["civic_lights"].id,
        optimization_data["civic_garden"].id,
    }

    assigned_officers = {item["officer_id"] for item in classical["assignments"]}
    assert optimization_data["safety_officer"].id not in assigned_officers
    assert optimization_data["unavailable_officer"].id not in assigned_officers
    assert assigned_officers.issubset(
        {optimization_data["lights_officer"].id, optimization_data["parking_officer"].id}
    )

    # Women Safety complaints, reports, and SOS events must never leak into a run.
    serialized = str(body).lower()
    assert "opt-safety-1" not in serialized
    assert "opt-sr-1" not in serialized
    assert "opt-sos-1" not in serialized
    assert optimization_data["safety_complaint"].id not in classical["unassigned_complaint_ids"]

    qaoa = body["qaoa_result"]
    assert qaoa is not None
    assert qaoa["status"] in {"ok", "skipped", "unavailable"}
    assert qaoa["problem"]["qubits_used"] <= 8 if "qubits_used" in qaoa["problem"] else True

    comparison = body["comparison"]
    assert comparison["summary"]
    assert comparison["winner"] in {"classical", "qaoa", "tie", None}


def test_optimization_is_admin_only(client, optimization_data) -> None:
    citizen = _login(client, "opt.citizen@example.com")
    officer = _login(client, "opt.lights@example.com")

    for headers in (citizen, officer):
        assert (
            client.post(
                "/api/optimization/runs",
                headers=headers,
                json={"max_complaints": 5, "max_officers": 5, "include_qaoa": False},
            ).status_code
            == 403
        )
        assert client.get("/api/optimization/runs", headers=headers).status_code == 403


def test_optimization_history(client, optimization_data) -> None:
    admin = _login(client, "opt.admin@example.com")

    created = client.post(
        "/api/optimization/runs",
        headers=admin,
        json={"max_complaints": 5, "max_officers": 5, "include_qaoa": False},
    )
    assert created.status_code == 201, created.text
    run_id = created.json()["id"]

    listing = client.get("/api/optimization/runs", headers=admin)
    assert listing.status_code == 200
    assert listing.json()["total"] >= 1

    detail = client.get(f"/api/optimization/runs/{run_id}", headers=admin)
    assert detail.status_code == 200
    assert detail.json()["id"] == run_id

    assert client.get("/api/optimization/runs/999999", headers=admin).status_code == 404


def test_qaoa_degrades_gracefully_when_qubit_limit_is_zero(
    client, optimization_data, monkeypatch
) -> None:
    from app.core.config import settings

    monkeypatch.setattr(settings, "qaoa_max_qubits", 0)
    admin = _login(client, "opt.admin@example.com")

    response = client.post(
        "/api/optimization/runs",
        headers=admin,
        json={"max_complaints": 5, "max_officers": 5, "include_qaoa": True},
    )
    assert response.status_code == 201, response.text
    body = response.json()

    # The classical baseline must still work even if QAOA cannot run.
    assert body["classical_result"]["status"] == "ok"
    assert body["classical_result"]["assigned_count"] == 2
    assert body["qaoa_result"]["status"] == "skipped"
    assert body["comparison"]["winner"] == "classical"

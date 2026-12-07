import base64

import pytest
from geoalchemy2.shape import from_shape
from shapely.geometry import Point
from sqlalchemy import select

from app.core.security import hash_password
from app.db.base import Base
from app.models.assets import CivicAsset, Garden, ParkingZone, StreetLight
from app.models.citizen import Citizen
from app.models.department import Department
from app.models.officer import Officer
from app.models.user import User
from app.models.ward import Ward
from app.services.safety_service import _sos_staff_recipients


PASSWORD = "Test@12345"
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/pLvAAAAAElFTkSuQmCC"
)


def _point(latitude: float, longitude: float):
    return from_shape(Point(longitude, latitude), srid=4326)


@pytest.fixture()
def seeded(db_session):
    for table in reversed(Base.metadata.sorted_tables):
        db_session.execute(table.delete())
    db_session.commit()

    lights_department = Department(
        name="Test Street Light Department",
        code="TEST-SL",
        description="Test street light department",
    )
    parking_department = Department(
        name="Test Parking Department",
        code="TEST-PK",
        description="Test parking department",
    )
    safety_department = Department(
        name="Test Women Safety Cell",
        code="DEMO-WS",
        description="Test safety department",
    )
    db_session.add_all([lights_department, parking_department, safety_department])
    db_session.flush()

    admin_user = User(
        email="phase3.admin@example.com",
        username="phase3.admin",
        full_name="Phase Three Admin",
        hashed_password=hash_password(PASSWORD),
        role="admin",
        is_active=True,
        is_verified=True,
    )
    citizen_user = User(
        email="phase3.citizen@example.com",
        username="phase3.citizen",
        full_name="Phase Three Citizen",
        hashed_password=hash_password(PASSWORD),
        role="citizen",
        is_active=True,
        is_verified=True,
    )
    safety_user = User(
        email="phase3.safety@example.com",
        username="phase3.safety",
        full_name="Phase Three Safety Officer",
        hashed_password=hash_password(PASSWORD),
        role="officer",
        is_active=True,
        is_verified=True,
    )
    parking_user = User(
        email="phase3.parking@example.com",
        username="phase3.parking",
        full_name="Phase Three Parking Officer",
        hashed_password=hash_password(PASSWORD),
        role="officer",
        is_active=True,
        is_verified=True,
    )
    db_session.add_all([admin_user, citizen_user, safety_user, parking_user])
    db_session.flush()

    citizen = Citizen(user_id=citizen_user.id)
    safety_officer = Officer(
        user_id=safety_user.id,
        department_id=safety_department.id,
        employee_code="TEST-WS-001",
        skills={"safety": True},
        is_available=True,
        max_active_assignments=8,
    )
    parking_officer = Officer(
        user_id=parking_user.id,
        department_id=parking_department.id,
        employee_code="TEST-PK-001",
        skills={"parking": True},
        is_available=True,
        max_active_assignments=8,
    )
    db_session.add_all([citizen, safety_officer, parking_officer])

    garden = Garden(
        name="Test Rose Garden",
        code="TEST-GD-01",
        description="Test garden",
        location=_point(31.492, 74.332),
        department_id=lights_department.id,
        area_sqm=1200.0,
        facilities={"benches": 4, "lights": 6, "playground": True},
        is_demo=False,
    )
    db_session.add(garden)
    db_session.flush()

    street_light = StreetLight(
        asset_code="TEST-SL-0001",
        pole_number="P-9001",
        location=_point(31.481, 74.321),
        department_id=lights_department.id,
        lamp_type="LED",
        status="working",
        is_demo=False,
    )
    civic_asset = CivicAsset(
        name="Test Bench",
        asset_type="bench",
        code="TEST-AST-001",
        description="Test bench",
        location=_point(31.493, 74.333),
        department_id=lights_department.id,
        garden_id=garden.id,
        condition="good",
        is_demo=False,
    )
    zone = ParkingZone(
        name="Test Central Parking",
        code="TEST-PK-ZONE",
        address="Test plaza",
        location=_point(31.486, 74.330),
        capacity=100,
        occupied_spaces=40,
        data_source="manual",
        hourly_rate=30,
        is_active=True,
        is_demo=False,
    )
    db_session.add_all([street_light, civic_asset, zone])
    db_session.commit()

    return {
        "garden_id": garden.id,
        "street_light_id": street_light.id,
        "civic_asset_id": civic_asset.id,
        "zone_id": zone.id,
    }


def _login(client, email: str) -> dict:
    response = client.post(
        "/api/auth/login", json={"email": email, "password": PASSWORD}
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


# ---------------------------------------------------------------------------
# Civic assets
# ---------------------------------------------------------------------------

def test_asset_lists_and_admin_only_updates(client, seeded) -> None:
    citizen = _login(client, "phase3.citizen@example.com")
    admin = _login(client, "phase3.admin@example.com")

    lights = client.get("/api/assets/street-lights", headers=citizen)
    assert lights.status_code == 200, lights.text
    assert lights.json()["total"] == 1
    assert lights.json()["items"][0]["asset_code"] == "TEST-SL-0001"
    assert lights.json()["items"][0]["latitude"] == pytest.approx(31.481)

    gardens = client.get("/api/assets/gardens", headers=citizen)
    assert gardens.status_code == 200
    assert gardens.json()["items"][0]["asset_count"] == 1

    civic = client.get("/api/assets", headers=citizen)
    assert civic.status_code == 200
    assert civic.json()["items"][0]["garden_name"] == "Test Rose Garden"

    # Citizens may read but not mutate infrastructure records.
    denied = client.patch(
        f"/api/assets/street-lights/{seeded['street_light_id']}",
        headers=citizen,
        json={"status": "faulty"},
    )
    assert denied.status_code == 403

    updated = client.patch(
        f"/api/assets/street-lights/{seeded['street_light_id']}",
        headers=admin,
        json={"status": "faulty", "lamp_type": "LED 120W"},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["status"] == "faulty"
    assert updated.json()["lamp_type"] == "LED 120W"

    light_location_update = client.patch(
        f"/api/assets/street-lights/{seeded['street_light_id']}",
        headers=admin,
        json={"latitude": 19.0213, "longitude": 72.8566},
    )
    assert light_location_update.status_code == 200, light_location_update.text
    assert light_location_update.json()["latitude"] == pytest.approx(19.0213)
    assert light_location_update.json()["longitude"] == pytest.approx(72.8566)

    garden_update = client.patch(
        f"/api/assets/gardens/{seeded['garden_id']}",
        headers=admin,
        json={"name": "Renamed Test Garden", "facilities": {"benches": 9}},
    )
    assert garden_update.status_code == 200, garden_update.text
    assert garden_update.json()["name"] == "Renamed Test Garden"

    garden_location_update = client.patch(
        f"/api/assets/gardens/{seeded['garden_id']}",
        headers=admin,
        json={"latitude": 19.0220, "longitude": 72.8570},
    )
    assert garden_location_update.status_code == 200, garden_location_update.text
    assert garden_location_update.json()["latitude"] == pytest.approx(19.0220)
    assert garden_location_update.json()["longitude"] == pytest.approx(72.8570)
    assert garden_update.json()["facilities"]["benches"] == 9

    asset_update = client.patch(
        f"/api/assets/{seeded['civic_asset_id']}",
        headers=admin,
        json={"condition": "damaged"},
    )
    assert asset_update.status_code == 200, asset_update.text
    assert asset_update.json()["condition"] == "damaged"


# ---------------------------------------------------------------------------
# Parking
# ---------------------------------------------------------------------------

def test_parking_zone_crud_and_occupancy(client, seeded) -> None:
    citizen = _login(client, "phase3.citizen@example.com")
    parking = _login(client, "phase3.parking@example.com")
    admin = _login(client, "phase3.admin@example.com")

    listing = client.get(
        "/api/parking/zones",
        headers=citizen,
        params={"latitude": 31.48, "longitude": 74.32},
    )
    assert listing.status_code == 200, listing.text
    zone = listing.json()["items"][0]
    assert zone["code"] == "TEST-PK-ZONE"
    assert zone["available_spaces"] == 60
    assert zone["occupancy_rate"] == pytest.approx(40.0)
    assert zone["distance_m"] is not None

    # Citizens cannot create or update zones.
    assert (
        client.post(
            "/api/parking/zones",
            headers=citizen,
            json={"name": "Nope", "code": "NOPE", "capacity": 10},
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/parking/zones/{seeded['zone_id']}",
            headers=citizen,
            json={"capacity": 10},
        ).status_code
        == 403
    )

    created = client.post(
        "/api/parking/zones",
        headers=admin,
        json={
            "name": "New Test Zone",
            "code": "TEST-NEW",
            "address": "New road",
            "latitude": 31.47,
            "longitude": 74.31,
            "capacity": 20,
            "occupied_spaces": 5,
            "data_source": "manual",
        },
    )
    assert created.status_code == 201, created.text
    assert created.json()["code"] == "TEST-NEW"
    assert created.json()["available_spaces"] == 15

    duplicate = client.post(
        "/api/parking/zones",
        headers=admin,
        json={"name": "Duplicate", "code": "TEST-NEW", "capacity": 10},
    )
    assert duplicate.status_code == 409

    occupancy = client.patch(
        f"/api/parking/zones/{seeded['zone_id']}/occupancy",
        headers=parking,
        json={
            "occupied_spaces": 70,
            "data_source": "computer_vision",
            "detected_vehicles": 70,
            "notes": "Camera count",
        },
    )
    assert occupancy.status_code == 200, occupancy.text
    assert occupancy.json()["occupied_spaces"] == 70
    assert occupancy.json()["data_source"] == "computer_vision"

    over_capacity = client.patch(
        f"/api/parking/zones/{seeded['zone_id']}/occupancy",
        headers=parking,
        json={"occupied_spaces": 500, "data_source": "manual"},
    )
    assert over_capacity.status_code == 400

    observations = client.get(
        f"/api/parking/zones/{seeded['zone_id']}/observations", headers=parking
    )
    assert observations.status_code == 200, observations.text
    assert len(observations.json()) == 1
    assert observations.json()[0]["detected_vehicles"] == 70

    citizen_observations = client.get(
        f"/api/parking/zones/{seeded['zone_id']}/observations", headers=citizen
    )
    assert citizen_observations.status_code == 403

    manual_observation = client.post(
        f"/api/parking/zones/{seeded['zone_id']}/observations",
        headers=parking,
        json={"detected_vehicles": 50, "source": "manual", "notes": "Manual tally"},
    )
    assert manual_observation.status_code == 201, manual_observation.text
    assert manual_observation.json()["occupancy_estimate"] == pytest.approx(0.5)

    refreshed = client.get(
        f"/api/parking/zones/{seeded['zone_id']}", headers=citizen
    )
    assert refreshed.status_code == 200
    assert refreshed.json()["occupied_spaces"] == 50


# ---------------------------------------------------------------------------
# Women Safety
# ---------------------------------------------------------------------------

def test_safety_permissions(client, seeded) -> None:
    admin = _login(client, "phase3.admin@example.com")
    citizen = _login(client, "phase3.citizen@example.com")
    safety = _login(client, "phase3.safety@example.com")
    parking = _login(client, "phase3.parking@example.com")

    admin_perms = client.get("/api/safety/permissions", headers=admin).json()
    assert admin_perms["can_manage"] is True

    safety_perms = client.get("/api/safety/permissions", headers=safety).json()
    assert safety_perms["can_manage"] is True
    assert safety_perms["department_name"] == "Test Women Safety Cell"

    parking_perms = client.get("/api/safety/permissions", headers=parking).json()
    assert parking_perms["can_manage"] is False

    citizen_perms = client.get("/api/safety/permissions", headers=citizen).json()
    assert citizen_perms["can_manage"] is False


def _create_safety_report(client, headers, *, anonymous: bool = False, with_image: bool = True):
    data = {
        "category": "harassment",
        "description": "Repeated harassment near the test bus stop in the evening.",
        "address": "Test Central Bus Stop",
        "latitude": "31.4799",
        "longitude": "74.3202",
        "is_anonymous": "true" if anonymous else "false",
    }
    files = {"files": ("safety.png", PNG, "image/png")} if with_image else None
    return client.post("/api/safety/reports", headers=headers, data=data, files=files)


def test_safety_report_privacy_and_workflow(client, seeded) -> None:
    citizen = _login(client, "phase3.citizen@example.com")
    safety = _login(client, "phase3.safety@example.com")
    parking = _login(client, "phase3.parking@example.com")
    admin = _login(client, "phase3.admin@example.com")

    created = _create_safety_report(client, citizen)
    assert created.status_code == 201, created.text
    report = created.json()
    report_id = report["id"]

    # Owner sees the address but never the exact coordinates.
    assert report["address"] == "Test Central Bus Stop"
    assert report["latitude"] is None
    assert report["longitude"] is None
    assert report["location_visible"] is False
    assert report["reporter_name"] == "Phase Three Citizen"
    assert len(report["images"]) == 1

    # Owner list is private to them and still coordinate-free.
    own_list = client.get("/api/safety/reports", headers=citizen)
    assert own_list.status_code == 200
    own_row = own_list.json()["items"][0]
    assert own_row["latitude"] is None

    # Safety staff see the exact coordinates and location flag.
    staff_list = client.get("/api/safety/reports", headers=safety)
    assert staff_list.status_code == 200
    staff_row = staff_list.json()["items"][0]
    assert staff_row["latitude"] == pytest.approx(31.4799)
    assert staff_row["longitude"] == pytest.approx(74.3202)
    assert staff_row["location_visible"] is True

    # Unrelated officers are denied entirely.
    assert client.get("/api/safety/reports", headers=parking).status_code == 403
    assert (
        client.get(f"/api/safety/reports/{report_id}", headers=parking).status_code
        == 403
    )

    # Owner can fetch their report image; unrelated staff cannot.
    image_id = report["images"][0]["id"]
    image = client.get(
        f"/api/safety/reports/{report_id}/images/{image_id}", headers=citizen
    )
    assert image.status_code == 200
    assert image.headers["content-type"].startswith("image/")
    assert (
        client.get(
            f"/api/safety/reports/{report_id}/images/{image_id}", headers=parking
        ).status_code
        == 403
    )

    # Citizens cannot change status; staff can move through the allowed workflow.
    assert (
        client.patch(
            f"/api/safety/reports/{report_id}/status",
            headers=citizen,
            json={"status": "resolved"},
        ).status_code
        == 403
    )

    under_review = client.patch(
        f"/api/safety/reports/{report_id}/status",
        headers=safety,
        json={"status": "under_review", "note": "Investigating."},
    )
    assert under_review.status_code == 200, under_review.text
    assert under_review.json()["status"] == "under_review"
    assert under_review.json()["reviewed_at"] is not None

    resolved = client.patch(
        f"/api/safety/reports/{report_id}/status",
        headers=admin,
        json={"status": "resolved", "note": "Handled."},
    )
    assert resolved.status_code == 200, resolved.text
    assert resolved.json()["status"] == "resolved"
    assert resolved.json()["resolved_at"] is not None

    # Invalid transition is rejected.
    invalid = client.patch(
        f"/api/safety/reports/{report_id}/status",
        headers=admin,
        json={"status": "reported"},
    )
    assert invalid.status_code == 400

    # The reporter was notified of the status changes.
    notifications = client.get("/api/notifications", headers=citizen)
    assert notifications.status_code == 200
    assert notifications.json()["total"] >= 1


def test_anonymous_safety_report_hides_reporter(client, seeded) -> None:
    citizen = _login(client, "phase3.citizen@example.com")
    safety = _login(client, "phase3.safety@example.com")

    created = _create_safety_report(client, citizen, anonymous=True, with_image=False)
    assert created.status_code == 201, created.text
    report = created.json()
    assert report["is_anonymous"] is True
    assert report["reporter_name"] == "Anonymous"

    staff_list = client.get("/api/safety/reports", headers=safety).json()
    assert staff_list["items"][0]["reporter_name"] == "Anonymous"


def test_safety_reports_are_separate_from_complaints(client, seeded) -> None:
    citizen = _login(client, "phase3.citizen@example.com")

    assert _create_safety_report(client, citizen).status_code == 201

    complaints = client.get("/api/complaints/my", headers=citizen)
    assert complaints.status_code == 200
    assert complaints.json()["total"] == 0


# ---------------------------------------------------------------------------
# SOS emergency workflow
# ---------------------------------------------------------------------------

def test_sos_staff_routing_prefers_citizens_ward_and_falls_back(db_session, seeded) -> None:
    ward_a = Ward(name="SOS Ward A", code="SOS-WA")
    ward_b = Ward(name="SOS Ward B", code="SOS-WB")
    db_session.add_all([ward_a, ward_b])
    db_session.flush()

    citizen = db_session.scalar(
        select(Citizen).join(User, Citizen.user_id == User.id).where(
            User.email == "phase3.citizen@example.com"
        )
    )
    safety_user = db_session.scalar(
        select(User).where(User.email == "phase3.safety@example.com")
    )
    safety_officer = db_session.scalar(
        select(Officer).where(Officer.user_id == safety_user.id)
    )
    parking_user = User(
        email="phase3.safety.other@example.com",
        username="phase3.safety.other",
        full_name="Other Ward Safety Officer",
        hashed_password=hash_password(PASSWORD),
        role="officer",
        is_active=True,
        is_verified=True,
    )
    db_session.add(parking_user)
    db_session.flush()
    from app.models.department import Department

    safety_department = db_session.scalar(
        select(Department).where(Department.code == "DEMO-WS")
    )
    other_ward_officer = Officer(
        user_id=parking_user.id,
        department_id=safety_department.id,
        ward_id=ward_b.id,
        employee_code="TEST-WS-OTHER",
        skills={"safety": True},
        is_available=True,
        max_active_assignments=8,
    )
    citizen.ward_id = ward_a.id
    safety_officer.ward_id = ward_a.id
    db_session.add(other_ward_officer)
    db_session.commit()

    recipients, routed_ward, mode = _sos_staff_recipients(db_session, citizen.user_id)
    recipient_ids = {user_id for user_id, _link in recipients}
    assert routed_ward == ward_a.id
    assert mode == "citizen_ward"
    assert safety_user.id in recipient_ids
    assert parking_user.id not in recipient_ids

    # If no Women Safety Cell officer is assigned to the citizen's ward,
    # route to all active Women Safety Cell officers rather than nobody.
    safety_officer.ward_id = None
    db_session.commit()
    recipients, routed_ward, mode = _sos_staff_recipients(db_session, citizen.user_id)
    recipient_ids = {user_id for user_id, _link in recipients}
    assert routed_ward == ward_a.id
    assert mode == "all_safety_officers_fallback"
    assert safety_user.id in recipient_ids
    assert parking_user.id in recipient_ids


def test_sos_workflow_and_privacy(client, seeded) -> None:
    citizen = _login(client, "phase3.citizen@example.com")
    safety = _login(client, "phase3.safety@example.com")
    parking = _login(client, "phase3.parking@example.com")
    admin = _login(client, "phase3.admin@example.com")

    created = client.post(
        "/api/safety/sos",
        headers=citizen,
        json={
            "latitude": 31.4812,
            "longitude": 74.3211,
            "address": "Test Market Block B",
            "message": "Need help now",
        },
    )
    assert created.status_code == 201, created.text
    event = created.json()
    event_id = event["id"]
    assert event["status"] == "active"
    # The reporter never receives exact coordinates back.
    assert event["latitude"] is None
    assert event["longitude"] is None
    assert event["location_visible"] is False
    assert event["address"] == "Test Market Block B"

    # The reporter's own history also hides coordinates.
    mine = client.get("/api/safety/sos/mine", headers=citizen)
    assert mine.status_code == 200
    assert mine.json()["items"][0]["latitude"] is None

    # Citizens cannot read the emergency queue.
    assert client.get("/api/safety/sos", headers=citizen).status_code == 403
    # Unrelated officers cannot read the queue either.
    assert client.get("/api/safety/sos", headers=parking).status_code == 403
    # Unrelated officers cannot fetch the event detail.
    assert client.get(f"/api/safety/sos/{event_id}", headers=parking).status_code == 403

    # Safety staff see the exact coordinates.
    queue = client.get("/api/safety/sos", headers=safety)
    assert queue.status_code == 200
    staff_event = queue.json()["items"][0]
    assert staff_event["latitude"] == pytest.approx(31.4812)
    assert staff_event["longitude"] == pytest.approx(74.3211)
    assert staff_event["location_visible"] is True
    assert staff_event["user_name"] == "Phase Three Citizen"

    acknowledged = client.post(
        f"/api/safety/sos/{event_id}/acknowledge", headers=safety
    )
    assert acknowledged.status_code == 200, acknowledged.text
    assert acknowledged.json()["status"] == "acknowledged"
    assert acknowledged.json()["acknowledged_at"] is not None

    resolved = client.post(
        f"/api/safety/sos/{event_id}/resolve",
        headers=admin,
        json={"note": "Person is safe."},
    )
    assert resolved.status_code == 200, resolved.text
    assert resolved.json()["status"] == "resolved"
    assert resolved.json()["resolved_at"] is not None
    assert resolved.json()["admin_notes"] == "Person is safe."

    # Cannot acknowledge an already resolved SOS.
    assert (
        client.post(
            f"/api/safety/sos/{event_id}/acknowledge", headers=safety
        ).status_code
        == 400
    )

    # The reporter was notified at each step.
    notifications = client.get("/api/notifications", headers=citizen)
    assert notifications.json()["total"] >= 1


def test_sos_cancel_rules(client, seeded) -> None:
    citizen = _login(client, "phase3.citizen@example.com")
    safety = _login(client, "phase3.safety@example.com")

    event_id = client.post(
        "/api/safety/sos", headers=citizen, json={"address": "Test Lane"}
    ).json()["id"]

    # Staff cannot cancel on behalf of the reporter.
    assert (
        client.post(f"/api/safety/sos/{event_id}/cancel", headers=safety).status_code
        == 403
    )

    cancelled = client.post(f"/api/safety/sos/{event_id}/cancel", headers=citizen)
    assert cancelled.status_code == 200, cancelled.text
    assert cancelled.json()["status"] == "cancelled"

    # A cancelled SOS cannot be cancelled twice.
    assert (
        client.post(f"/api/safety/sos/{event_id}/cancel", headers=citizen).status_code
        == 400
    )


def test_sos_not_included_in_complaint_optimization(client, seeded) -> None:
    citizen = _login(client, "phase3.citizen@example.com")

    assert (
        client.post(
            "/api/safety/sos", headers=citizen, json={"address": "Test Lane"}
        ).status_code
        == 201
    )

    complaints = client.get("/api/complaints/my", headers=citizen)
    assert complaints.status_code == 200
    assert complaints.json()["total"] == 0


# ---------------------------------------------------------------------------
# Parking image analysis (Phase 5)
# ---------------------------------------------------------------------------

def test_parking_image_analysis_degrades_without_yolo(
    client, seeded, monkeypatch
) -> None:
    from app.core.config import settings

    monkeypatch.setattr(settings, "yolo_model_path", None)

    parking = _login(client, "phase3.parking@example.com")
    citizen = _login(client, "phase3.citizen@example.com")

    files = {"file": ("zone.png", PNG, "image/png")}
    response = client.post(
        f"/api/parking/zones/{seeded['zone_id']}/analyze-image",
        headers=parking,
        files=files,
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["available"] is False
    assert body["applied"] is False
    assert body["detected_vehicles"] == 0
    assert body["zone"]["code"] == "TEST-PK-ZONE"

    # An unavailable model must not create an observation row.
    observations = client.get(
        f"/api/parking/zones/{seeded['zone_id']}/observations", headers=parking
    )
    assert observations.status_code == 200
    assert observations.json() == []

    # Citizens cannot run officer-only image analysis.
    denied = client.post(
        f"/api/parking/zones/{seeded['zone_id']}/analyze-image",
        headers=citizen,
        files={"file": ("zone.png", PNG, "image/png")},
    )
    assert denied.status_code == 403


def test_ai_status_reports_optional_services(client, seeded, monkeypatch) -> None:
    from app.core.config import settings

    monkeypatch.setattr(settings, "yolo_model_path", None)
    monkeypatch.setattr(settings, "llm_provider", "none")
    monkeypatch.setattr(settings, "llm_api_key", None)

    citizen = _login(client, "phase3.citizen@example.com")
    response = client.get("/api/ai/status", headers=citizen)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["vision"]["quality_analysis"] is True
    assert body["vision"]["object_detection"]["available"] is False
    assert body["llm"]["available"] is False
    # Secrets must never be exposed.
    assert "api_key" not in str(body).lower()


# ---------------------------------------------------------------------------
# GIS overview (Phase 6)
# ---------------------------------------------------------------------------

def test_gis_overview_is_privacy_safe(client, seeded) -> None:
    admin = _login(client, "phase3.admin@example.com")
    parking = _login(client, "phase3.parking@example.com")
    citizen = _login(client, "phase3.citizen@example.com")

    response = client.get("/api/gis/overview", headers=admin)
    assert response.status_code == 200, response.text
    body = response.json()

    layers = {layer["key"]: layer["count"] for layer in body["layers"]}
    assert layers["street_lights"] == 1
    assert layers["gardens"] == 1
    assert layers["parking"] == 1
    assert layers["assets"] == 1

    feature_ids = {feature["id"] for feature in body["features"]}
    assert f"sl-{seeded['street_light_id']}" in feature_ids
    assert f"gd-{seeded['garden_id']}" in feature_ids
    assert f"pk-{seeded['zone_id']}" in feature_ids
    assert f"ast-{seeded['civic_asset_id']}" in feature_ids

    # Women Safety data must never appear on the general city map.
    serialized = str(body).lower()
    assert "safety_report" not in serialized
    assert "sos_event" not in serialized

    # Officers only see complaints assigned to them, and the API says so.
    officer_body = client.get("/api/gis/overview", headers=parking).json()
    assert officer_body["complaint_summary"]["visible"] == 0
    assert any("assigned to you" in notice for notice in officer_body["notices"])

    # Citizens cannot read the city-wide GIS overview.
    assert client.get("/api/gis/overview", headers=citizen).status_code == 403

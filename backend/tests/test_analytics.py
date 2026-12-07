from datetime import datetime, timedelta, timezone

import pytest
from geoalchemy2.shape import from_shape
from shapely.geometry import Point

from app.core.security import hash_password
from app.db.base import Base
from app.models.assets import CivicAsset, Garden, ParkingZone, StreetLight
from app.models.citizen import Citizen
from app.models.complaint import AIPrediction, AuditLog, Complaint
from app.models.department import Department
from app.models.officer import Officer
from app.models.safety import SOSEvent, SafetyReport
from app.models.user import User


PASSWORD = "Test@12345"


def _point(latitude: float, longitude: float):
    return from_shape(Point(longitude, latitude), srid=4326)


@pytest.fixture()
def analytics_data(db_session):
    for table in reversed(Base.metadata.sorted_tables):
        db_session.execute(table.delete())
    db_session.commit()

    department = Department(name="Analytics Street Lights", code="AN-SL")
    safety_department = Department(name="Analytics Safety Cell", code="DEMO-WS")
    db_session.add_all([department, safety_department])
    db_session.flush()

    admin = User(
        email="an.admin@example.com",
        username="an.admin",
        full_name="Analytics Admin",
        hashed_password=hash_password(PASSWORD),
        role="admin",
        is_active=True,
        is_verified=True,
    )
    officer_user = User(
        email="an.officer@example.com",
        username="an.officer",
        full_name="Analytics Officer",
        hashed_password=hash_password(PASSWORD),
        role="officer",
        is_active=True,
        is_verified=True,
    )
    citizen_user = User(
        email="an.citizen@example.com",
        username="an.citizen",
        full_name="Analytics Citizen",
        hashed_password=hash_password(PASSWORD),
        role="citizen",
        is_active=True,
        is_verified=True,
    )
    db_session.add_all([admin, officer_user, citizen_user])
    db_session.flush()

    officer = Officer(
        user_id=officer_user.id,
        department_id=department.id,
        employee_code="AN-OFF-001",
        skills={"street_light": True},
        is_available=True,
        max_active_assignments=4,
    )
    citizen = Citizen(user_id=citizen_user.id)
    db_session.add_all([officer, citizen])
    db_session.flush()

    complaint = Complaint(
        public_id="AN-CIVIC-001",
        created_by_user_id=citizen_user.id,
        citizen_id=citizen.id,
        service_type="street_light",
        issue_type="Street light fault",
        title="Analytics street light fault",
        description="A street light is not working on the analytics test road.",
        address="Analytics road",
        location=_point(31.482, 74.321),
        status="pending_assignment",
        priority="high",
        priority_score=80,
        severity=4,
        department_id=department.id,
        category_id=None,
        is_demo=False,
    )
    safety_report = SafetyReport(
        public_id="AN-SR-001",
        reporter_user_id=citizen_user.id,
        category="harassment",
        description="PRIVATE safety report details must not leak.",
        location=_point(31.499, 74.399),
        address="PRIVATE address must not leak",
        status="reported",
        is_anonymous=False,
    )
    sos_event = SOSEvent(
        public_id="AN-SOS-001",
        user_id=citizen_user.id,
        location=_point(31.499, 74.399),
        address="PRIVATE SOS address must not leak",
        status="active",
    )
    db_session.add_all([complaint, safety_report, sos_event])
    db_session.flush()

    db_session.add_all(
        [
            AIPrediction(
                complaint_id=complaint.id,
                provider="rule_based",
                model_name="urbanos-keyword-v1",
                predicted_category="street_light",
                predicted_issue_type="Street light fault",
                severity=4,
                suggested_priority="high",
                confidence=0.82,
                explanation="Keyword match on 'street light'.",
                raw={"matched": ["street light", "dark"]},
            ),
            AIPrediction(
                complaint_id=complaint.id,
                provider="vision",
                model_name="opencv-quality",
                predicted_category="street_light",
                predicted_issue_type="Street light fault",
                severity=3,
                suggested_priority="medium",
                confidence=0.44,
                explanation="Image quality statistics only.",
                raw={},
            ),
        ]
    )

    base_time = datetime.now(timezone.utc)
    db_session.add_all(
        [
            AuditLog(
                actor_user_id=admin.id,
                action="optimization.run",
                entity_type="optimization_run",
                entity_id="1",
                details={"winner": "classical"},
                created_at=base_time - timedelta(minutes=5),
            ),
            AuditLog(
                actor_user_id=None,
                action="system.startup",
                entity_type="system",
                entity_id=None,
                details={},
                created_at=base_time - timedelta(minutes=10),
            ),
        ]
    )

    db_session.add_all(
        [
            StreetLight(
                asset_code="AN-LIGHT-001",
                pole_number="AN-POLE-1",
                location=_point(31.482, 74.321),
                department_id=department.id,
                lamp_type="LED",
                status="working",
                is_demo=False,
            ),
            Garden(
                name="Analytics Garden",
                code="AN-GD-001",
                location=_point(31.482, 74.321),
                department_id=department.id,
                area_sqm=1200,
                facilities={"benches": 4},
                is_demo=False,
            ),
            CivicAsset(
                name="Analytics Bench",
                asset_type="bench",
                code="AN-ASSET-001",
                location=_point(31.482, 74.321),
                department_id=department.id,
                condition="fair",
                is_demo=False,
            ),
            ParkingZone(
                name="Analytics Parking",
                code="AN-PK-001",
                location=_point(31.482, 74.321),
                capacity=40,
                occupied_spaces=10,
                is_active=True,
                is_demo=False,
            ),
        ]
    )

    db_session.commit()

    return {
        "admin": admin,
        "officer": officer,
        "department": department,
        "officer_user": officer_user,
        "citizen_user": citizen_user,
        "complaint": complaint,
    }


def _login(client, email: str) -> dict:
    response = client.post(
        "/api/auth/login", json={"email": email, "password": PASSWORD}
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_analytics_overview_is_admin_only_and_private(client, analytics_data) -> None:
    admin = _login(client, "an.admin@example.com")
    response = client.get("/api/analytics/overview", headers=admin)
    assert response.status_code == 200, response.text
    body = response.json()

    assert body["complaints"]["total"] >= 1
    assert body["complaints"]["by_priority"].get("high") == 1
    assert body["assets"]["parking"]["occupancy_rate"] == 25.0
    assert body["assets"]["street_lights"]["by_status"].get("working") == 1
    assert body["officers"]["total"] >= 1
    assert body["ai"]["predictions"] == 2
    assert body["ai"]["by_provider"].get("rule_based") == 1
    assert body["safety"]["active_sos"] == 1
    assert len(body["complaints"]["trend"]) == 14

    # Aggregate safety counts are allowed, but private exact details are not.
    serialized = str(body).lower()
    assert "an-sr-001" not in serialized
    assert "an-sos-001" not in serialized
    assert "private address" not in serialized
    assert "private safety report" not in serialized

    for email in ("an.officer@example.com", "an.citizen@example.com"):
        headers = _login(client, email)
        assert client.get("/api/analytics/overview", headers=headers).status_code == 403


def test_audit_logs_are_admin_only_with_pagination_and_filters(
    client, analytics_data
) -> None:
    admin = _login(client, "an.admin@example.com")
    citizen = _login(client, "an.citizen@example.com")

    assert client.get("/api/audit-logs", headers=citizen).status_code == 403

    response = client.get("/api/audit-logs?page=1&size=1", headers=admin)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["total"] == 2
    assert body["page"] == 1
    assert body["size"] == 1
    assert len(body["items"]) == 1

    # Newest audit entry first.
    assert body["items"][0]["action"] == "optimization.run"
    assert body["items"][0]["actor_name"] == "Analytics Admin"

    filtered = client.get(
        "/api/audit-logs?action=system.startup", headers=admin
    )
    assert filtered.status_code == 200
    filtered_body = filtered.json()
    assert filtered_body["total"] == 1
    assert filtered_body["items"][0]["entity_type"] == "system"
    assert filtered_body["items"][0]["actor_name"] == "System"


def test_ai_predictions_are_admin_only(client, analytics_data) -> None:
    admin = _login(client, "an.admin@example.com")
    officer = _login(client, "an.officer@example.com")

    assert client.get("/api/ai/predictions", headers=officer).status_code == 403

    response = client.get("/api/ai/predictions", headers=admin)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["total"] == 2
    assert len(body["items"]) == 2
    assert body["items"][0]["complaint_public_id"] == "AN-CIVIC-001"
    assert body["items"][0]["provider"] in {"rule_based", "vision"}

    filtered = client.get(
        "/api/ai/predictions?provider=rule_based", headers=admin
    )
    assert filtered.status_code == 200
    filtered_body = filtered.json()
    assert filtered_body["total"] == 1
    assert filtered_body["items"][0]["provider"] == "rule_based"
    assert filtered_body["items"][0]["confidence"] == pytest.approx(0.82)


def test_department_management_is_admin_only(client, analytics_data) -> None:
    admin = _login(client, "an.admin@example.com")
    citizen = _login(client, "an.citizen@example.com")

    assert client.get("/api/departments/all", headers=citizen).status_code == 403

    created = client.post(
        "/api/departments",
        headers=admin,
        json={
            "name": "Analytics Parks",
            "code": "AN-PK",
            "description": "Created during tests.",
        },
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["code"] == "AN-PK"
    assert body["officer_count"] == 0

    duplicate = client.post(
        "/api/departments",
        headers=admin,
        json={"name": "Analytics Parks", "code": "AN-PK-2"},
    )
    assert duplicate.status_code == 409

    listing = client.get("/api/departments/all", headers=admin)
    assert listing.status_code == 200
    assert any(row["code"] == "AN-PK" for row in listing.json())

    updated = client.patch(
        f"/api/departments/{body['id']}",
        headers=admin,
        json={"description": "Updated description.", "is_active": False},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["is_active"] is False

    # The public directory only exposes active departments.
    public_listing = client.get("/api/departments", headers=admin)
    assert public_listing.status_code == 200
    assert all(row["code"] != "AN-PK" for row in public_listing.json())


def test_admin_can_update_officer_capacity_and_availability(
    client, analytics_data
) -> None:
    admin = _login(client, "an.admin@example.com")
    citizen = _login(client, "an.citizen@example.com")
    officer_id = analytics_data["officer"].id

    assert (
        client.patch(
            f"/api/officers/{officer_id}",
            headers=citizen,
            json={"is_available": False},
        ).status_code
        == 403
    )

    response = client.patch(
        f"/api/officers/{officer_id}",
        headers=admin,
        json={
            "is_available": False,
            "max_active_assignments": 3,
            "phone": "0300-0000000",
            "skills": {"street_light": True, "garden": False},
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["id"] == officer_id
    assert body["is_available"] is False
    assert body["max_active_assignments"] == 3
    assert body["phone"] == "0300-0000000"
    assert body["skills"]["street_light"] is True

    assert (
        client.patch(
            "/api/officers/999999", headers=admin, json={"is_available": True}
        ).status_code
        == 404
    )

import base64

import pytest

from app.ai.classifier import classify_complaint
from app.ai.priority import calculate_priority, priority_from_score
from app.core.enums import Priority
from app.core.security import hash_password
from app.db.base import Base
from app.models.citizen import Citizen
from app.models.complaint import ComplaintCategory
from app.models.department import Department
from app.models.officer import Officer
from app.models.user import User


PASSWORD = "Test@12345"
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/pLvAAAAAElFTkSuQmCC"
)


@pytest.fixture()
def seeded(db_session):
    # Each workflow test starts from a clean database. Several fixtures use
    # fixed unique codes (department, employee code, emails), so without this
    # reset the second test in a session collides on a unique constraint.
    for table in reversed(Base.metadata.sorted_tables):
        db_session.execute(table.delete())
    db_session.commit()

    department = Department(
        name="Test Street Light Department",
        code="TEST-SL",
        description="Test department",
    )
    db_session.add(department)
    db_session.flush()

    sl_category = ComplaintCategory(
        code="SL-NOT-WORKING",
        name="Street light not working",
        service_type="street_light",
        description="Test category",
        default_department_id=department.id,
        default_severity=4,
        sla_hours=48,
        is_active=True,
    )
    general_category = ComplaintCategory(
        code="GN-OTHER",
        name="General civic issue",
        service_type="general",
        description="Fallback",
        default_severity=2,
        sla_hours=120,
        is_active=True,
    )
    db_session.add_all([sl_category, general_category])
    db_session.flush()

    admin = User(
        email="phase2.admin@example.com",
        username="phase2.admin",
        full_name="Phase Two Admin",
        hashed_password=hash_password(PASSWORD),
        role="admin",
        is_active=True,
        is_verified=True,
    )
    officer_user = User(
        email="phase2.officer@example.com",
        username="phase2.officer",
        full_name="Phase Two Officer",
        hashed_password=hash_password(PASSWORD),
        role="officer",
        is_active=True,
        is_verified=True,
    )
    citizen_user = User(
        email="phase2.citizen@example.com",
        username="phase2.citizen",
        full_name="Phase Two Citizen",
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
        employee_code="TEST-OFF-001",
        skills={"street_light": True},
        is_available=True,
        max_active_assignments=8,
    )
    citizen = Citizen(user_id=citizen_user.id)
    db_session.add_all([officer, citizen])
    db_session.commit()

    return {
        "department": department,
        "officer_id": officer.id,
        "citizen_id": citizen.id,
    }


def _login(client, email: str) -> dict:
    response = client.post(
        "/api/auth/login", json={"email": email, "password": PASSWORD}
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def _create_complaint(client, headers: dict, **overrides):
    data = {
        "service_type": "street_light",
        "title": "Street light not working",
        "description": "The street light is not working and the road is dark.",
        "address": "Test road",
        "latitude": "31.481",
        "longitude": "74.321",
        "issue_type": "Street light not working",
    }
    data.update(overrides)
    return client.post(
        "/api/complaints",
        headers=headers,
        data=data,
        files={"files": ("light.png", PNG, "image/png")},
    )


def test_classifier_and_priority_are_explainable() -> None:
    result = classify_complaint(
        service_type="street_light",
        description="The street light is not working and the road is very dark.",
        issue_type="Street light not working",
        has_image=True,
    )
    assert result["category_code"] == "SL-NOT-WORKING"
    assert 1 <= result["severity"] <= 5
    assert 0 <= result["confidence"] <= 1
    assert result["provider"] == "rule_based"

    priority = calculate_priority(
        severity=result["severity"],
        service_type="street_light",
        has_image=True,
        previous_complaints=2,
        description="dark and dangerous road",
    )
    assert 0 <= priority["score"] <= 100
    assert priority["priority"] in {item.value for item in Priority}
    assert "priority_factors" not in priority
    assert priority["factors"]["total"] == priority["score"]

    assert priority_from_score(10) == Priority.LOW
    assert priority_from_score(50) == Priority.MEDIUM
    assert priority_from_score(70) == Priority.HIGH
    assert priority_from_score(90) == Priority.CRITICAL


def test_create_complaint_with_image_and_ai(client, seeded) -> None:
    citizen = _login(client, "phase2.citizen@example.com")

    response = _create_complaint(client, citizen)
    assert response.status_code == 201, response.text
    body = response.json()

    assert body["status"] == "pending_assignment"
    assert body["category"]["code"] == "SL-NOT-WORKING"
    assert body["severity"] >= 1
    assert body["priority"] in {item.value for item in Priority}
    assert body["latitude"] == pytest.approx(31.481)
    assert body["longitude"] == pytest.approx(74.321)
    assert body["sla_deadline"] is not None
    assert body["department_id"] is not None
    assert body["ai_prediction"]["provider"] == "rule_based"
    assert len(body["images"]) == 1
    assert len(body["status_history"]) == 3

    image_url = body["images"][0]["url"]
    image_response = client.get(image_url, headers=citizen)
    assert image_response.status_code == 200
    assert image_response.headers["content-type"].startswith("image/")

    listing = client.get("/api/complaints", headers=citizen)
    assert listing.status_code == 200
    assert listing.json()["total"] >= 1

    summary = client.get("/api/complaints/summary", headers=citizen)
    assert summary.status_code == 200
    assert summary.json()["total"] >= 1
    assert summary.json()["unread_notifications"] >= 1


def test_role_scoping_and_permissions(client, seeded) -> None:
    citizen = _login(client, "phase2.citizen@example.com")
    officer = _login(client, "phase2.officer@example.com")

    created = _create_complaint(client, citizen).json()

    # Officer cannot see an unassigned complaint.
    detail = client.get(f"/api/complaints/{created['id']}", headers=officer)
    assert detail.status_code == 403

    # Citizen cannot manage users or change status.
    assert client.get("/api/users", headers=citizen).status_code == 403
    status_response = client.patch(
        f"/api/complaints/{created['id']}/status",
        headers=citizen,
        json={"status": "closed", "note": "not allowed"},
    )
    assert status_response.status_code == 403

    # Officer cannot assign complaints.
    assign_response = client.post(
        f"/api/complaints/{created['id']}/assign",
        headers=officer,
        json={"officer_id": seeded["officer_id"]},
    )
    assert assign_response.status_code == 403


def test_full_complaint_workflow(client, seeded) -> None:
    citizen = _login(client, "phase2.citizen@example.com")
    officer = _login(client, "phase2.officer@example.com")
    admin = _login(client, "phase2.admin@example.com")

    created = _create_complaint(client, citizen).json()
    complaint_id = created["id"]

    assigned = client.post(
        f"/api/complaints/{complaint_id}/assign",
        headers=admin,
        json={"officer_id": seeded["officer_id"], "note": "Assign to test officer"},
    )
    assert assigned.status_code == 200, assigned.text
    assert assigned.json()["status"] == "assigned"
    assert assigned.json()["assigned_officer"]["id"] == seeded["officer_id"]

    tasks = client.get("/api/complaints?status=assigned", headers=officer)
    assert any(item["id"] == complaint_id for item in tasks.json()["items"])

    accepted = client.post(
        f"/api/complaints/{complaint_id}/assignment-response",
        headers=officer,
        json={"accept": True},
    )
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["status"] == "accepted"

    in_progress = client.patch(
        f"/api/complaints/{complaint_id}/status",
        headers=officer,
        json={"status": "in_progress", "note": "Work started."},
    )
    assert in_progress.status_code == 200
    assert in_progress.json()["status"] == "in_progress"

    evidence = client.post(
        f"/api/complaints/{complaint_id}/evidence",
        headers=officer,
        data={"description": "Replacement installed."},
        files={"file": ("evidence.png", PNG, "image/png")},
    )
    assert evidence.status_code == 200, evidence.text
    assert evidence.json()["status"] == "verification_pending"

    resolved = client.patch(
        f"/api/complaints/{complaint_id}/status",
        headers=admin,
        json={"status": "resolved", "note": "Evidence verified."},
    )
    assert resolved.status_code == 200, resolved.text
    assert resolved.json()["status"] == "resolved"

    closed = client.patch(
        f"/api/complaints/{complaint_id}/status",
        headers=admin,
        json={"status": "closed", "note": "Closed."},
    )
    assert closed.status_code == 200
    assert closed.json()["status"] == "closed"
    assert closed.json()["closed_at"] is not None

    final = client.get(f"/api/complaints/{complaint_id}", headers=citizen).json()
    transitions = [row["to_status"] for row in final["status_history"]]
    assert transitions == [
        "submitted",
        "ai_processing",
        "pending_assignment",
        "assigned",
        "accepted",
        "in_progress",
        "verification_pending",
        "resolved",
        "closed",
    ]

    # Closed is terminal.
    invalid = client.patch(
        f"/api/complaints/{complaint_id}/status",
        headers=admin,
        json={"status": "in_progress", "note": "invalid"},
    )
    assert invalid.status_code == 400


def test_rejection_returns_complaint_to_assignable_state(client, seeded) -> None:
    citizen = _login(client, "phase2.citizen@example.com")
    officer = _login(client, "phase2.officer@example.com")
    admin = _login(client, "phase2.admin@example.com")

    complaint_id = _create_complaint(client, citizen).json()["id"]
    client.post(
        f"/api/complaints/{complaint_id}/assign",
        headers=admin,
        json={"officer_id": seeded["officer_id"]},
    )

    rejected = client.post(
        f"/api/complaints/{complaint_id}/assignment-response",
        headers=officer,
        json={"accept": False, "reason": "Outside my ward."},
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["status"] == "pending_assignment"
    assert rejected.json()["assigned_officer"] is None

    # A rejection reason is mandatory.
    client.post(
        f"/api/complaints/{complaint_id}/assign",
        headers=admin,
        json={"officer_id": seeded["officer_id"]},
    )
    missing_reason = client.post(
        f"/api/complaints/{complaint_id}/assignment-response",
        headers=officer,
        json={"accept": False},
    )
    assert missing_reason.status_code == 400


def test_notifications_can_be_read(client, seeded) -> None:
    citizen = _login(client, "phase2.citizen@example.com")
    _create_complaint(client, citizen)

    notifications = client.get("/api/notifications", headers=citizen)
    assert notifications.status_code == 200
    body = notifications.json()
    assert body["total"] >= 1
    assert body["unread"] >= 1

    notification_id = body["items"][0]["id"]
    read = client.post(
        f"/api/notifications/{notification_id}/read",
        headers=citizen,
        json={"is_read": True},
    )
    assert read.status_code == 200
    assert read.json()["is_read"] is True

    read_all = client.post("/api/notifications/read-all", headers=citizen)
    assert read_all.status_code == 200

    after = client.get("/api/notifications", headers=citizen).json()
    assert after["unread"] == 0

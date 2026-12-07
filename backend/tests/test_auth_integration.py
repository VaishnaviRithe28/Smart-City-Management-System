def test_health_endpoint(client) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_register_login_and_me(client) -> None:
    register_payload = {
        "email": "new.citizen@example.com",
        "username": "new.citizen",
        "full_name": "New Citizen",
        "password": "Citizen@12345",
    }

    register_response = client.post("/api/auth/register", json=register_payload)
    assert register_response.status_code == 201, register_response.text
    assert register_response.json()["role"] == "citizen"

    login_response = client.post(
        "/api/auth/login",
        json={"email": register_payload["email"], "password": register_payload["password"]},
    )
    assert login_response.status_code == 200, login_response.text
    token = login_response.json()["access_token"]
    assert token

    me_response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert me_response.status_code == 200, me_response.text
    assert me_response.json()["email"] == register_payload["email"]


def test_citizen_cannot_list_users(client) -> None:
    client.post(
        "/api/auth/register",
        json={
            "email": "blocked.citizen@example.com",
            "username": "blocked.citizen",
            "full_name": "Blocked Citizen",
            "password": "Citizen@12345",
        },
    )
    login = client.post(
        "/api/auth/login",
        json={"email": "blocked.citizen@example.com", "password": "Citizen@12345"},
    )
    token = login.json()["access_token"]

    response = client.get(
        "/api/users",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 403

import json

from app.core.config import settings
from app.services import sms_service


def test_normalize_indian_mobile_number():
    assert sms_service.normalize_indian_mobile("9876543210") == "919876543210"
    assert sms_service.normalize_indian_mobile("+91 98765 43210") == "919876543210"


def test_sms_is_not_reported_as_sent_without_gateway_credentials(monkeypatch):
    monkeypatch.setattr(settings, "sms_mode", "live")
    monkeypatch.setattr(settings, "msg91_auth_key", None)
    monkeypatch.setattr(settings, "msg91_sos_template_id", None)
    monkeypatch.setattr(settings, "public_api_base_url", None)
    status, request_id, error = sms_service.send_sos_sms(
        phone="9876543210",
        sos_public_id="SOS-TEST",
        acknowledgement_url="https://example.test/ack/token",
        client_id="12",
    )
    assert status == "not_configured"
    assert request_id is None
    assert error


def test_msg91_sms_request_uses_approved_template_variables(monkeypatch):
    monkeypatch.setattr(settings, "sms_mode", "live")
    monkeypatch.setattr(settings, "msg91_auth_key", "test-auth")
    monkeypatch.setattr(settings, "msg91_sos_template_id", "approved-template-id")
    monkeypatch.setattr(settings, "public_api_base_url", "https://api.example.test")

    captured = {}

    class FakeResponse:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def read(self):
            return b'{"type":"success","message":"request-123"}'

    def fake_urlopen(request, timeout):
        captured["url"] = request.full_url
        captured["payload"] = json.loads(request.data.decode("utf-8"))
        captured["timeout"] = timeout
        return FakeResponse()

    monkeypatch.setattr(sms_service, "urlopen", fake_urlopen)
    status, request_id, error = sms_service.send_sos_sms(
        phone="9876543210",
        sos_public_id="SOS-TEST",
        acknowledgement_url="https://api.example.test/api/safety/sos/contact-ack/token",
        client_id="12",
    )

    assert status == "accepted"
    assert request_id == "request-123"
    assert error is None
    assert captured["url"] == sms_service.MSG91_FLOW_URL
    recipient = captured["payload"]["recipients"][0]
    assert recipient["mobiles"] == "919876543210"
    assert recipient["VAR1"] == "SOS-TEST"
    assert recipient["VAR2"].endswith("/token")


def test_demo_mode_simulates_sms_without_network_call(monkeypatch):
    monkeypatch.setattr(settings, "sms_mode", "demo")

    def unexpected_network_call(*_args, **_kwargs):
        raise AssertionError("Demo mode must never call the SMS provider")

    monkeypatch.setattr(sms_service, "urlopen", unexpected_network_call)
    status, request_id, error = sms_service.send_sos_sms(
        phone="9876543210",
        sos_public_id="SOS-DEMO",
        acknowledgement_url="http://127.0.0.1:8000/api/safety/sos/contact-ack/demo-token",
        client_id="12",
    )
    assert status == "simulated"
    assert request_id is None
    assert error is None

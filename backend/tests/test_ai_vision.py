import numpy as np
import pytest

from app.ai import classifier, llm, vision
from app.core.config import settings


cv2 = pytest.importorskip("cv2")


def _photo(color: int = 140, size: int = 64) -> bytes:
    image = np.full((size, size, 3), color, dtype=np.uint8)
    # Add texture so blur/contrast statistics are not trivially zero.
    image[::4, ::4] = 30
    ok, buffer = cv2.imencode(".png", image)
    assert ok
    return buffer.tobytes()


def test_image_quality_reports_dimensions() -> None:
    result = vision.image_quality(_photo())
    assert result["available"] is True
    assert result["status"] == "ok"
    assert result["width"] == 64
    assert result["height"] == 64
    assert result["blur_score"] is not None


def test_image_quality_rejects_invalid_bytes() -> None:
    result = vision.image_quality(b"definitely not an image")
    assert result["available"] is False
    assert result["status"] == "invalid"


def test_detection_is_unavailable_without_model(monkeypatch) -> None:
    monkeypatch.setattr(settings, "yolo_model_path", None)
    result = vision.detect_objects(_photo(), vehicle_only=True)
    assert result["available"] is False
    assert result["status"] == "unavailable"
    assert result["detections"] == []


def test_complaint_analysis_degrades_gracefully(monkeypatch) -> None:
    monkeypatch.setattr(settings, "yolo_model_path", None)
    result = vision.analyze_complaint_image(_photo())
    assert result["quality"]["available"] is True
    assert result["detection"]["available"] is False
    assert result["summary"]


def test_parking_analysis_reports_no_vehicles_when_unavailable(monkeypatch) -> None:
    monkeypatch.setattr(settings, "yolo_model_path", None)
    result = vision.analyze_parking_image(_photo())
    assert result["available"] is False
    assert result["detected_vehicles"] == 0


def test_llm_is_unavailable_without_key(monkeypatch) -> None:
    monkeypatch.setattr(settings, "llm_provider", "openai")
    monkeypatch.setattr(settings, "llm_api_key", None)
    assert llm.llm_available() is False
    assert (
        llm.classify_with_llm(
            service_type="street_light", description="the street light is off"
        )
        is None
    )


def test_classifier_uses_rule_based_by_default(monkeypatch) -> None:
    monkeypatch.setattr(settings, "llm_provider", "none")
    monkeypatch.setattr(settings, "llm_api_key", None)
    result = classifier.classify_complaint(
        service_type="street_light",
        description="The street light is not working and the road is dark",
        issue_type="Street light not working",
    )
    assert result["provider"] == "rule_based"
    assert result["category_code"] == "SL-NOT-WORKING"


def test_classifier_accepts_vision_signals(monkeypatch) -> None:
    monkeypatch.setattr(settings, "llm_provider", "none")
    monkeypatch.setattr(settings, "llm_api_key", None)
    vision_payload = {
        "signals": ["car", "image may be blurry"],
        "summary": "1 car detected.",
        "detection": {"available": True, "detections": [{"label": "car"}]},
    }
    result = classifier.classify_complaint(
        service_type="parking",
        description="Someone blocked the crossing near the market",
        vision=vision_payload,
    )
    assert result["provider"] == "rule_based"
    assert "Image signals" in result["explanation"]

"""Computer-vision helpers for complaint evidence and parking occupancy.

The module is deliberately defensive:

* OpenCV is imported lazily so the API can still boot if it is missing.
* YOLO is only loaded when ``YOLO_MODEL_PATH`` points to an existing local
  ``.pt`` file. We never download a model at request time.
* Every helper returns a plain, JSON-safe dictionary instead of raising, so a
  missing model degrades to an explicit ``unavailable`` status rather than
  breaking the citizen or officer workflow.
"""

from __future__ import annotations

from pathlib import Path

from app.core.config import BACKEND_DIR, PROJECT_ROOT, settings

# COCO class ids for road vehicles. The default YOLO detection models use COCO.
VEHICLE_CLASS_IDS = {
    2: "car",
    3: "motorcycle",
    5: "bus",
    7: "truck",
}

_MODEL = None
_MODEL_PATH: str | None = None


def _resolve_model_path() -> Path | None:
    configured = (settings.yolo_model_path or "").strip()
    if not configured:
        return None
    candidate = Path(configured)
    if not candidate.is_absolute():
        # Allow paths relative to the backend or the repository root.
        for base in (BACKEND_DIR, PROJECT_ROOT):
            option = (base / candidate).resolve()
            if option.is_file():
                return option
        candidate = (BACKEND_DIR / candidate).resolve()
    return candidate


def _load_model():
    """Return a cached (model, error) pair without ever downloading weights."""
    global _MODEL, _MODEL_PATH

    path = _resolve_model_path()
    if path is None:
        return None, "No local YOLO model is configured (YOLO_MODEL_PATH is empty)."
    if not path.is_file():
        return None, f"Configured YOLO model was not found at {path.name}."
    if _MODEL is not None and _MODEL_PATH == str(path):
        return _MODEL, None

    try:
        from ultralytics import YOLO  # imported lazily; can be slow

        _MODEL = YOLO(str(path))
        _MODEL_PATH = str(path)
        return _MODEL, None
    except Exception as exc:  # pragma: no cover - depends on local install
        _MODEL = None
        _MODEL_PATH = None
        return None, f"YOLO model could not be loaded ({type(exc).__name__})."


def _decode_image(data: bytes):
    try:
        import cv2
        import numpy as np
    except Exception as exc:  # pragma: no cover - depends on local install
        return None, f"OpenCV is unavailable ({type(exc).__name__})."

    if not data:
        return None, "The image file is empty."
    if len(data) > settings.max_upload_size_mb * 1024 * 1024:
        return None, "The image is larger than the configured upload limit."
    buffer = np.frombuffer(data, dtype=np.uint8)
    image = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
    if image is None:
        return None, "The uploaded file could not be decoded as an image."
    return image, None


def image_quality(data: bytes) -> dict:
    """Basic quality statistics used to flag blurry or badly lit evidence."""
    image, error = _decode_image(data)
    if image is None:
        return {
            "available": False,
            "status": "invalid",
            "reason": error,
            "width": None,
            "height": None,
            "blur_score": None,
            "brightness": None,
            "contrast": None,
        }

    try:
        import cv2

        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        brightness = float(gray.mean())
        contrast = float(gray.std())
    except Exception as exc:  # pragma: no cover - defensive
        return {
            "available": False,
            "status": "invalid",
            "reason": f"Quality analysis failed ({type(exc).__name__}).",
            "width": int(image.shape[1]),
            "height": int(image.shape[0]),
            "blur_score": None,
            "brightness": None,
            "contrast": None,
        }

    warnings: list[str] = []
    if blur_score < 45.0:
        warnings.append("image may be blurry")
    if brightness < 45.0:
        warnings.append("image may be underexposed")
    elif brightness > 215.0:
        warnings.append("image may be overexposed")

    return {
        "available": True,
        "status": "ok",
        "reason": None,
        "width": int(image.shape[1]),
        "height": int(image.shape[0]),
        "blur_score": round(blur_score, 2),
        "brightness": round(brightness, 2),
        "contrast": round(contrast, 2),
        "warnings": warnings,
    }


def detect_objects(data: bytes, *, vehicle_only: bool = False) -> dict:
    """Run the optional local YOLO model and return JSON-safe detections."""
    image, error = _decode_image(data)
    if image is None:
        return {
            "available": False,
            "status": "invalid",
            "reason": error,
            "model_name": None,
            "detections": [],
            "counts": {},
        }

    model, model_error = _load_model()
    if model is None:
        return {
            "available": False,
            "status": "unavailable",
            "reason": model_error,
            "model_name": None,
            "detections": [],
            "counts": {},
        }

    try:
        results = model.predict(
            source=image,
            conf=float(settings.yolo_confidence),
            verbose=False,
        )
    except Exception as exc:  # pragma: no cover - depends on local install
        return {
            "available": False,
            "status": "unavailable",
            "reason": f"Detection failed ({type(exc).__name__}).",
            "model_name": None,
            "detections": [],
            "counts": {},
        }

    detections: list[dict] = []
    counts: dict[str, int] = {}
    names = getattr(model, "names", {}) or {}
    for result in results:
        boxes = getattr(result, "boxes", None)
        if boxes is None:
            continue
        for box in boxes:
            try:
                class_id = int(box.cls[0].item())
            except Exception:  # pragma: no cover - defensive
                continue
            label = str(names.get(class_id, class_id))
            if vehicle_only and class_id not in VEHICLE_CLASS_IDS:
                continue
            try:
                confidence = float(box.conf[0].item())
            except Exception:  # pragma: no cover - defensive
                confidence = 0.0
            coords: list[float] = []
            try:
                coords = [round(float(value), 1) for value in box.xyxy[0].tolist()]
            except Exception:  # pragma: no cover - defensive
                coords = []
            detections.append(
                {
                    "label": label,
                    "confidence": round(confidence, 4),
                    "box": coords,
                }
            )
            counts[label] = counts.get(label, 0) + 1

    return {
        "available": True,
        "status": "ok",
        "reason": None,
        "model_name": _MODEL_PATH.rsplit("/", 1)[-1].rsplit("\\", 1)[-1],
        "detections": detections,
        "counts": counts,
    }


def analyze_complaint_image(data: bytes) -> dict:
    """Combine quality checks and detections into a compact evidence record."""
    quality = image_quality(data)
    detection = detect_objects(data)

    signals: list[str] = []
    if quality.get("available"):
        signals.extend(quality.get("warnings", []))
    if detection.get("available"):
        signals.extend(sorted(detection.get("counts", {}).keys()))

    if detection.get("available"):
        summary = (
            f"Photo analysed with {detection['model_name']}: "
            f"{len(detection['detections'])} object(s) detected."
        )
    elif quality.get("available"):
        summary = (
            f"Photo quality checked ({quality['width']}x{quality['height']}); "
            "object detection is unavailable."
        )
    else:
        summary = quality.get("reason") or "The image could not be analysed."

    return {
        "quality": quality,
        "detection": detection,
        "signals": signals,
        "summary": summary,
    }


def analyze_parking_image(data: bytes) -> dict:
    """Count vehicles in a parking photo and estimate occupied spaces."""
    quality = image_quality(data)
    detection = detect_objects(data, vehicle_only=True)
    detected_vehicles = len(detection["detections"]) if detection["available"] else 0

    if detection["available"]:
        summary = (
            f"{detected_vehicles} vehicle(s) detected with {detection['model_name']}."
        )
    else:
        summary = detection.get("reason") or "Vehicle detection is unavailable."

    return {
        "available": detection["available"],
        "status": detection["status"],
        "reason": detection.get("reason"),
        "model_name": detection.get("model_name"),
        "detections": detection.get("detections", []),
        "vehicle_counts": detection.get("counts", {}),
        "detected_vehicles": detected_vehicles,
        "quality": quality,
        "summary": summary,
    }


def vision_status() -> dict:
    """Public, secret-free summary used by the AI status endpoint."""
    path = _resolve_model_path()
    if path is None:
        reason = "No local YOLO model is configured (YOLO_MODEL_PATH is empty)."
    elif not path.is_file():
        reason = f"Configured YOLO model was not found at {path.name}."
    else:
        reason = None
    return {
        "quality_analysis": True,
        "object_detection": {
            "available": reason is None,
            "model_configured": path is not None,
            "model_file_present": bool(path and path.is_file()),
            "reason": reason,
        },
    }

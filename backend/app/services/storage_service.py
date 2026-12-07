"""Local file storage with a backend abstraction.

The interface is intentionally small so a future S3/MinIO backend can implement
the same methods without changing complaint services.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Protocol

from app.core.config import settings
from app.core.errors import AppError


ALLOWED_CONTENT_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

MAGIC_BYTES = {
    "image/jpeg": (b"\xff\xd8\xff",),
    "image/png": (b"\x89PNG\r\n\x1a\n",),
}


class StorageBackend(Protocol):
    def save(self, data: bytes, original_name: str, content_type: str, folder: str) -> str: ...

    def path_for(self, relative_path: str) -> Path: ...

    def delete(self, relative_path: str) -> None: ...


def _detect_content_type(data: bytes) -> str | None:
    for content_type, signatures in MAGIC_BYTES.items():
        if any(data.startswith(signature) for signature in signatures):
            return content_type
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def validate_image(data: bytes, declared_content_type: str | None) -> str:
    """Validate image type and size, returning the canonical content type."""
    max_bytes = settings.max_upload_size_mb * 1024 * 1024
    if not data:
        raise AppError(400, "The uploaded image is empty.")
    if len(data) > max_bytes:
        raise AppError(
            413,
            f"Image exceeds the {settings.max_upload_size_mb} MB upload limit.",
        )

    detected = _detect_content_type(data)
    if detected is None:
        raise AppError(
            400,
            "Unsupported image format. Upload a JPEG, PNG, or WEBP image.",
        )
    if declared_content_type and declared_content_type not in ALLOWED_CONTENT_TYPES:
        raise AppError(400, "Unsupported image content type.")

    return detected


class LocalStorage:
    """Stores files under the configured local storage root."""

    def __init__(self, root: Path | None = None) -> None:
        self.root = (root or settings.storage_root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def save(self, data: bytes, original_name: str, content_type: str, folder: str) -> str:
        content_type = validate_image(data, content_type)
        extension = ALLOWED_CONTENT_TYPES[content_type]
        now = datetime.now(timezone.utc)
        relative_dir = Path(folder) / str(now.year) / f"{now.month:02d}"
        target_dir = (self.root / relative_dir).resolve()
        if self.root not in target_dir.parents and target_dir != self.root:
            raise AppError(400, "Invalid storage destination.")

        target_dir.mkdir(parents=True, exist_ok=True)
        safe_name = f"{uuid.uuid4().hex}{extension}"
        target = target_dir / safe_name
        target.write_bytes(data)
        return str((relative_dir / safe_name).as_posix())

    def path_for(self, relative_path: str) -> Path:
        candidate = (self.root / relative_path).resolve()
        if self.root not in candidate.parents and candidate != self.root:
            raise AppError(400, "Invalid storage path.")
        if not candidate.is_file():
            raise AppError(404, "Stored file not found.")
        return candidate

    def delete(self, relative_path: str) -> None:
        try:
            self.path_for(relative_path).unlink(missing_ok=True)
        except AppError:
            pass


storage = LocalStorage()

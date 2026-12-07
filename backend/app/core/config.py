from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BACKEND_DIR.parent


class Settings(BaseSettings):
    app_name: str = "AI Powered Urban Operating System"
    app_env: str = "development"
    api_v1_prefix: str = "/api"

    database_url: str = (
        "postgresql+psycopg://postgres:CHANGE_ME@localhost:5432/urban_os"
    )
    test_database_url: str = (
        "postgresql+psycopg://postgres:CHANGE_ME@localhost:5432/urban_os_test"
    )

    secret_key: str = "dev-only-change-this-secret"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 60

    # SMS_MODE=demo simulates SMS locally; SMS_MODE=live uses the configured gateway.
    sms_mode: Literal["demo", "live"] = "demo"
    # Optional MSG91 SMS gateway configuration. Keep secrets in backend/.env.
    msg91_auth_key: str | None = None
    msg91_sos_template_id: str | None = None
    msg91_webhook_secret: str | None = None
    public_api_base_url: str | None = None
    sos_contact_ack_timeout_seconds: int = 90
    sos_escalation_poll_seconds: int = 10

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    storage_root: Path = PROJECT_ROOT / "storage"
    upload_dir: Path = PROJECT_ROOT / "storage" / "uploads"
    evidence_dir: Path = PROJECT_ROOT / "storage" / "evidence"
    demo_dir: Path = PROJECT_ROOT / "storage" / "demos"

    max_upload_size_mb: int = 10

    llm_api_key: str | None = None
    llm_provider: str = "none"
    llm_base_url: str = "https://api.openai.com/v1"
    llm_model: str = "gpt-4o-mini"
    llm_timeout_seconds: float = 12.0
    # Only ask the optional LLM when the local rules are not confident.
    llm_min_rule_confidence: float = 0.6

    yolo_model_path: str | None = None
    yolo_confidence: float = 0.35

    # QAOA is a small demonstration, not a production solver. Keep the
    # subproblem tiny so an admin request stays reasonably responsive.
    qaoa_max_qubits: int = 6

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def ensure_storage_dirs(self) -> None:
        for directory in (
            self.storage_root,
            self.upload_dir,
            self.evidence_dir,
            self.demo_dir,
        ):
            directory.mkdir(parents=True, exist_ok=True)


@lru_cache()
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
settings.ensure_storage_dirs()

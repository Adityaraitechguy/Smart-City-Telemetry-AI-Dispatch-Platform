"""Runtime configuration loaded from environment variables (.env supported).

No secrets are hardcoded: SMTP credentials are only read from the environment.
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

try:  # optional dependency, keeps tests runnable without it
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parents[1] / ".env")
except ImportError:  # pragma: no cover
    pass

BACKEND_DIR = Path(__file__).resolve().parents[1]


def _bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _float(name: str, default: float) -> float:
    raw = os.getenv(name)
    return float(raw) if raw else default


@dataclass(frozen=True)
class Settings:
    db_path: Path = field(
        default_factory=lambda: Path(os.getenv("DB_PATH", str(BACKEND_DIR / "data" / "audit.db")))
    )
    model_path: Path = field(
        default_factory=lambda: Path(
            os.getenv("MODEL_PATH", str(BACKEND_DIR / "engine" / "artifacts" / "risk_rf.joblib"))
        )
    )
    report_path: Path = field(
        default_factory=lambda: Path(
            os.getenv("TEST_REPORT_PATH", str(BACKEND_DIR / "reports" / "test_report.json"))
        )
    )
    cors_origins: tuple[str, ...] = field(
        default_factory=lambda: tuple(
            o.strip()
            for o in os.getenv(
                "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
            ).split(",")
            if o.strip()
        )
    )
    throttle_seconds: float = field(default_factory=lambda: _float("THROTTLE_SECONDS", 120.0))
    osrm_enabled: bool = field(default_factory=lambda: _bool("OSRM_ENABLED", True))
    osrm_url: str = field(
        default_factory=lambda: os.getenv("OSRM_URL", "https://router.project-osrm.org")
    )
    osrm_timeout_s: float = field(default_factory=lambda: _float("OSRM_TIMEOUT_S", 2.5))
    # Missions are replayed faster than real time so a 12-minute drive is visible in ~36 s.
    demo_time_compression: float = field(
        default_factory=lambda: _float("DEMO_TIME_COMPRESSION", 20.0)
    )
    email_enabled: bool = field(default_factory=lambda: _bool("EMAIL_ENABLED", False))
    smtp_host: str = field(default_factory=lambda: os.getenv("SMTP_HOST", ""))
    smtp_port: int = field(default_factory=lambda: int(os.getenv("SMTP_PORT", "587")))
    smtp_user: str = field(default_factory=lambda: os.getenv("SMTP_USER", ""))
    smtp_password: str = field(default_factory=lambda: os.getenv("SMTP_PASSWORD", ""))
    smtp_from: str = field(default_factory=lambda: os.getenv("SMTP_FROM", ""))
    smtp_to: str = field(default_factory=lambda: os.getenv("SMTP_TO", ""))

    @property
    def smtp_configured(self) -> bool:
        return bool(self.smtp_host and self.smtp_from and self.smtp_to)


settings = Settings()

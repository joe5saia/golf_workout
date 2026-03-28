"""Application configuration for the golf workout app."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    """Runtime settings loaded from environment variables."""

    app_name: str = os.getenv("APP_NAME", "Golf Workout")
    app_base_path: str = os.getenv("APP_BASE_PATH", "/golf")
    app_host: str = os.getenv("APP_HOST", "kittenserver-1.taild4e01a.ts.net")
    plan_slug: str = os.getenv("PLAN_SLUG", "golf-fitness-v1")
    database_url: str = os.getenv("DATABASE_URL", "sqlite:////data/golf.db")
    data_dir: Path = Path(__file__).resolve().parent / "data"
    templates_dir: Path = Path(__file__).resolve().parent / "templates"
    static_dir: Path = Path(__file__).resolve().parent / "static"


settings = Settings()

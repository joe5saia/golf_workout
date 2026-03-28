"""Helpers for loading and validating the structured golf workout plan."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from .config import settings

REQUIRED_TOP_LEVEL_KEYS = {
    "plan_slug",
    "title",
    "duration_weeks",
    "metrics",
    "phases",
    "schedule",
    "baseline_sections",
    "references",
    "instructions",
}


class PlanValidationError(ValueError):
    """Raised when the plan JSON is invalid."""


@lru_cache(maxsize=1)
def load_plan() -> dict[str, Any]:
    """Load and validate the workout plan JSON file."""

    plan_path = Path(settings.data_dir) / "golf_plan.json"
    with plan_path.open("r", encoding="utf-8") as file:
        plan = json.load(file)

    missing = REQUIRED_TOP_LEVEL_KEYS.difference(plan)
    if missing:
        raise PlanValidationError(f"Plan is missing required keys: {sorted(missing)}")

    if plan["plan_slug"] != settings.plan_slug:
        raise PlanValidationError(
            f"Configured plan slug {settings.plan_slug!r} does not match plan file"
        )

    metric_keys = [metric["key"] for metric in plan["metrics"]]
    if len(metric_keys) != len(set(metric_keys)):
        raise PlanValidationError("Metric keys must be unique")

    return plan


def get_metric_keys() -> set[str]:
    """Return the set of valid tracker metric keys."""

    return {metric["key"] for metric in load_plan()["metrics"]}


def validate_plan_slug(plan_slug: str) -> None:
    """Validate that the request references the supported plan."""

    if plan_slug != settings.plan_slug:
        raise PlanValidationError(f"Unknown plan slug: {plan_slug}")

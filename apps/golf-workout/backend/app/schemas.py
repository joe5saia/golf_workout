"""Pydantic schemas shared by the page and JSON APIs."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class MetricDefinition(BaseModel):
    """Definition for a tracker metric."""

    key: str
    label: str
    unit: str = ""


class ProgressEntryUpsertRequest(BaseModel):
    """Write request for a tracker metric."""

    plan_slug: str = Field(min_length=1)
    metric_key: str = Field(min_length=1)
    week_index: int = Field(ge=1)
    value: str = Field(default="")


class ProgressEntryResponse(BaseModel):
    """Serialized tracker entry."""

    model_config = ConfigDict(from_attributes=True)

    plan_slug: str
    metric_key: str
    week_index: int
    value: str
    updated_at: datetime


class WeeklyNoteUpsertRequest(BaseModel):
    """Write request for a weekly note."""

    plan_slug: str = Field(min_length=1)
    week_index: int = Field(ge=1)
    note: str = Field(default="")


class WeeklyNoteResponse(BaseModel):
    """Serialized weekly note."""

    model_config = ConfigDict(from_attributes=True)

    plan_slug: str
    week_index: int
    note: str
    updated_at: datetime


class ProgressListResponse(BaseModel):
    """Hydration payload for tracker entries and notes."""

    plan_slug: str
    entries: list[ProgressEntryResponse]
    notes: list[WeeklyNoteResponse]


class PlanResponse(BaseModel):
    """Structured workout plan exposed to the frontend."""

    plan_slug: str
    title: str
    subtitle: str
    duration_weeks: int
    sessions_per_week: int
    workouts_total: int
    hero: dict[str, Any]
    overview: dict[str, Any]
    schedule: list[dict[str, Any]]
    baseline_sections: list[dict[str, Any]]
    phases: list[dict[str, Any]]
    metrics: list[MetricDefinition]
    references: list[dict[str, Any]]
    instructions: dict[str, list[str]]

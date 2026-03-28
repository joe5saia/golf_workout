"""Database models for persisted tracker data."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import DateTime, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def utcnow() -> datetime:
    """Return a timezone-aware UTC timestamp."""

    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    """Base class for all ORM models."""


class TrackerEntry(Base):
    """Persisted tracker value for a specific week and metric."""

    __tablename__ = "tracker_entries"
    __table_args__ = (
        UniqueConstraint(
            "plan_slug",
            "metric_key",
            "week_index",
            name="uq_tracker_plan_metric_week",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    plan_slug: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    metric_key: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    week_index: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    value: Mapped[str] = mapped_column(String(255), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        onupdate=utcnow,
    )


class WeeklyNote(Base):
    """Persisted weekly note for the plan."""

    __tablename__ = "weekly_notes"
    __table_args__ = (
        UniqueConstraint("plan_slug", "week_index", name="uq_weekly_note_plan_week"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    plan_slug: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    week_index: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    note: Mapped[str] = mapped_column(Text, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        onupdate=utcnow,
    )

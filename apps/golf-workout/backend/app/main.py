"""FastAPI entrypoint for the golf workout app."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .db import get_session, init_db
from .models import TrackerEntry, WeeklyNote
from .plan_loader import PlanValidationError, get_metric_keys, load_plan, validate_plan_slug
from .schemas import (
    PlanResponse,
    ProgressEntryResponse,
    ProgressEntryUpsertRequest,
    ProgressListResponse,
    WeeklyNoteResponse,
    WeeklyNoteUpsertRequest,
)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize SQLite tables and validate the plan before handling requests."""

    init_db()
    load_plan()
    yield


app = FastAPI(title=settings.app_name, lifespan=lifespan)
app.mount(
    f"{settings.app_base_path}/static",
    StaticFiles(directory=Path(settings.static_dir)),
    name="static",
)
templates = Jinja2Templates(directory=str(settings.templates_dir))


@app.exception_handler(PlanValidationError)
async def plan_validation_exception_handler(_: Request, exc: PlanValidationError) -> JSONResponse:
    """Return a client-friendly error for plan validation failures."""

    return JSONResponse(status_code=400, content={"detail": str(exc)})


@app.get(f"{settings.app_base_path}/", response_class=HTMLResponse)
def golf_plan_page(request: Request) -> HTMLResponse:
    """Render the main workout app page."""

    plan = load_plan()
    return templates.TemplateResponse(
        request=request,
        name="golf_plan.html",
        context={
            "page_title": plan["title"],
            "base_path": settings.app_base_path,
            "app_config": {
                "basePath": settings.app_base_path,
                "planSlug": settings.plan_slug,
            },
        },
    )


@app.get(f"{settings.app_base_path}/healthz")
def healthz() -> dict[str, str]:
    """Simple container health endpoint."""

    return {"status": "ok"}


@app.get(f"{settings.app_base_path}/api/plan", response_model=PlanResponse)
def get_plan() -> PlanResponse:
    """Return the structured workout plan used by the frontend."""

    return PlanResponse.model_validate(load_plan())


@app.get(f"{settings.app_base_path}/api/progress", response_model=ProgressListResponse)
def get_progress(
    plan: str = Query(..., min_length=1),
    session: Session = Depends(get_session),
) -> ProgressListResponse:
    """Return all saved tracker entries and notes for a plan."""

    validate_plan_slug(plan)
    entries = session.scalars(
        select(TrackerEntry)
        .where(TrackerEntry.plan_slug == plan)
        .order_by(TrackerEntry.week_index, TrackerEntry.metric_key)
    ).all()
    notes = session.scalars(
        select(WeeklyNote)
        .where(WeeklyNote.plan_slug == plan)
        .order_by(WeeklyNote.week_index)
    ).all()
    return ProgressListResponse(
        plan_slug=plan,
        entries=[ProgressEntryResponse.model_validate(entry) for entry in entries],
        notes=[WeeklyNoteResponse.model_validate(note) for note in notes],
    )


@app.put(f"{settings.app_base_path}/api/progress", response_model=ProgressEntryResponse)
def put_progress(
    payload: ProgressEntryUpsertRequest,
    session: Session = Depends(get_session),
) -> ProgressEntryResponse:
    """Insert or update a saved tracker value."""

    validate_plan_slug(payload.plan_slug)
    if payload.metric_key not in get_metric_keys():
        raise HTTPException(status_code=400, detail="Invalid metric key")

    entry = session.scalar(
        select(TrackerEntry).where(
            TrackerEntry.plan_slug == payload.plan_slug,
            TrackerEntry.metric_key == payload.metric_key,
            TrackerEntry.week_index == payload.week_index,
        )
    )
    if entry is None:
        entry = TrackerEntry(
            plan_slug=payload.plan_slug,
            metric_key=payload.metric_key,
            week_index=payload.week_index,
            value=payload.value,
        )
        session.add(entry)
    else:
        entry.value = payload.value

    session.commit()
    session.refresh(entry)
    return ProgressEntryResponse.model_validate(entry)


@app.put(f"{settings.app_base_path}/api/weekly-note", response_model=WeeklyNoteResponse)
def put_weekly_note(
    payload: WeeklyNoteUpsertRequest,
    session: Session = Depends(get_session),
) -> WeeklyNoteResponse:
    """Insert or update a saved weekly note."""

    validate_plan_slug(payload.plan_slug)

    note = session.scalar(
        select(WeeklyNote).where(
            WeeklyNote.plan_slug == payload.plan_slug,
            WeeklyNote.week_index == payload.week_index,
        )
    )
    if note is None:
        note = WeeklyNote(
            plan_slug=payload.plan_slug,
            week_index=payload.week_index,
            note=payload.note,
        )
        session.add(note)
    else:
        note.note = payload.note

    session.commit()
    session.refresh(note)
    return WeeklyNoteResponse.model_validate(note)

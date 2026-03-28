# Golf Workout Project — Agent Guidelines

## Project overview

A private FastAPI web app serving an 8-week golf fitness plan at `/golf/`, deployed
on `kittenserver-1.taild4e01a.ts.net` behind Traefik via Docker Compose. No
authentication — security relies on Tailscale network access only.

See `implementation-plan.md` for the full specification.

## Repository layout

```text
apps/golf-workout/                 # App root (docker-compose.yml, .env.example, README)
  backend/                         # Python package root
    Dockerfile
    requirements.txt               # Pinned production + dev deps
    pyproject.toml                  # Project metadata, pytest config
    app/                           # FastAPI application package
      main.py                      # Routes, lifespan, static/template mounting
      config.py                    # Frozen-dataclass settings from env vars
      db.py                        # SQLAlchemy engine, session factory, init_db()
      models.py                    # ORM models (TrackerEntry, WeeklyNote)
      schemas.py                   # Pydantic request/response schemas
      plan_loader.py               # JSON plan loader with validation + caching
      data/golf_plan.json          # All workout content (metrics, phases, schedule)
      templates/golf_plan.html     # Jinja2 page shell
      static/
        app.js                     # Client-side rendering, autosave, fetch logic
        styles.css                 # Extracted CSS
    tests/                         # pytest test suite
      conftest.py                  # Fixtures (isolated SQLite DB, TestClient)
      test_pages.py                # Page + healthz tests
      test_progress_api.py         # Tracker entry CRUD + validation tests
      test_notes_api.py            # Weekly note upsert tests
golf_workout_plan.html             # Original single-file reference (do not modify)
implementation-plan.md             # Full project spec and work breakdown
```

## Coding conventions

### Python (backend)

- **Python ≥ 3.13** for development; Dockerfile currently uses 3.12-slim.
- `from __future__ import annotations` at the top of every module.
- Module-level docstrings on every file; function/class docstrings required.
- Type hints on all function signatures (parameters and return types).
- Use `pathlib.Path` for filesystem paths, never `os.path`.
- Imports sorted: stdlib → third-party → local (relative imports within `app/`).
- Frozen `dataclass` for settings; Pydantic `BaseModel` for API schemas.
- SQLAlchemy 2.0 declarative style with `Mapped[]` and `mapped_column()`.
- Format with `ruff format`, lint with `ruff check --fix`.

### JavaScript (frontend)

- Vanilla JS — no frameworks or build tools.
- Global `APP_CONFIG` injected from the Jinja2 template; all API URLs built via `apiUrl()`.
- All user-supplied text escaped through `escapeHtml()` before insertion.
- Debounced autosave for tracker inputs and note textareas.
- State managed in a plain `state` object with `Map` instances.

### CSS

- Single stylesheet at `static/styles.css`.
- All paths must work under the `/golf/` prefix.

## Key architecture decisions

- **Single structured data file** — `data/golf_plan.json` contains all workout
  content. Edit that file to change exercises, metrics, phases, or schedule.
  The plan is validated at startup by `plan_loader.py`.
- **Plan is cached** — `load_plan()` uses `@lru_cache`; changes require a restart.
- **Upsert pattern** — tracker entries and weekly notes use SELECT-then-INSERT/UPDATE
  with unique constraints (`plan_slug` + `metric_key` + `week_index` for entries,
  `plan_slug` + `week_index` for notes).
- **Path prefix** — every route, static mount, and fetch URL must be under
  `settings.app_base_path` (default `/golf`). Never hardcode `/` as root.
- **No authentication** — the app is served only on a Tailscale network.

## Environment variables

| Variable        | Default                                      | Purpose                      |
|-----------------|----------------------------------------------|------------------------------|
| `APP_HOST`      | `kittenserver-1.taild4e01a.ts.net`           | Traefik `Host()` match       |
| `APP_BASE_PATH` | `/golf`                                      | URL prefix for all routes    |
| `PLAN_SLUG`     | `golf-fitness-v1`                            | Must match `golf_plan.json`  |
| `DATABASE_URL`  | `sqlite:////data/golf.db`                    | SQLAlchemy connection string |

**Never edit `.env` files directly** — only the user may change them.

## Running tests

```bash
cd apps/golf-workout/backend
pytest
```

Tests use a temporary SQLite database created per test via the `client` fixture
in `conftest.py`. The fixture overrides `db.engine` and `db.SessionLocal` and
clears `app.dependency_overrides` on teardown.

## Running locally

```bash
cd apps/golf-workout/backend
export APP_BASE_PATH=/golf
export DATABASE_URL=sqlite:///$(pwd)/local-golf.db
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

## Docker deployment

```bash
cd apps/golf-workout
docker compose up --build
```

The Compose service joins the external `proxy` network and exposes Traefik labels
for path-based routing. SQLite data is persisted to the `golf_workout_data` named
volume at `/data/golf.db` inside the container.

## Important rules

- **Do not modify** `golf_workout_plan.html` in the repo root — it is a read-only
  reference of the original single-file app.
- **Do not modify** `.env` or `.env.example` — only the user may change environment
  configuration.
- All new API routes must be prefixed with `settings.app_base_path`.
- All new metrics must be added to `data/golf_plan.json` with a unique `key`.
- Always run `pytest` after making backend changes and confirm all tests pass.
- Always run `ruff check --fix` and `ruff format` after editing Python files.

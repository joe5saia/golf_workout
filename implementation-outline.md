# Golf Workout App Implementation Outline

## Purpose
Build a small private web app from `golf_workout_plan.html` and deploy it on kittenserver at `/golf/` using the existing Docker + Traefik pattern.

## Scope for v1
We will implement:
- a single FastAPI service
- server-rendered HTML with static CSS and vanilla JavaScript
- SQLite-backed progress persistence
- Traefik routing on the existing Tailscale hostname
- basic deployment files for Docker Compose

We will not fully specify every future app feature here. This outline focuses on the high-level implementation structure.

---

## 1. High-level architecture

### Runtime shape
- **Reverse proxy:** existing Traefik instance on kittenserver
- **App service:** one FastAPI container (`golf-web`)
- **Database:** SQLite file mounted at `/data/golf.db`
- **Access URL:** `http://kittenserver-1.taild4e01a.ts.net/golf/`

### Responsibilities
- **FastAPI app**
  - renders the main page
  - serves static assets
  - exposes JSON endpoints for tracker data
  - reads/writes SQLite data
- **Browser JavaScript**
  - renders dynamic tracker/workout UI
  - handles accordion interactions
  - loads persisted progress from the API
  - debounced autosave back to the API

---

## 2. Packages and libraries

### Backend packages
- **fastapi** — web framework and API routes
- **uvicorn** — ASGI server for the container
- **jinja2** — HTML templates
- **sqlmodel** or **sqlalchemy** — SQLite data access
- **pydantic** — request/response validation

### Frontend packages
- None required for v1.
- Use:
  - plain HTML
  - plain CSS
  - vanilla JavaScript

### Infrastructure packages/tools
- **Docker** — container build/runtime
- **Docker Compose** — deployment definition
- **Traefik** — routing to the app under `/golf`

### Testing packages
- **pytest** — test runner
- **httpx** or FastAPI `TestClient` — API/integration tests

---

## 3. App structure

```text
apps/golf-workout/
  docker-compose.yml
  .env
  README.md
  backend/
    Dockerfile
    requirements.txt
    app/
      main.py
      db.py
      models.py
      schemas.py
      plan_loader.py
      templates/
        golf_plan.html
      static/
        styles.css
        app.js
      data/
        golf_plan.json
    tests/
      test_pages.py
      test_progress_api.py
      test_notes_api.py
```

### File responsibilities
- `docker-compose.yml` — service, volume, network, Traefik labels
- `.env` — runtime configuration such as app port and DB path
- `backend/Dockerfile` — app image build
- `requirements.txt` — Python dependencies
- `app/main.py` — FastAPI app, routes, startup wiring
- `app/db.py` — SQLite engine/session setup
- `app/models.py` — table definitions
- `app/schemas.py` — request/response payload models
- `app/plan_loader.py` — loads structured workout/metric definitions
- `templates/golf_plan.html` — main HTML page template
- `static/styles.css` — extracted CSS
- `static/app.js` — client logic and API calls
- `data/golf_plan.json` — structured workout and tracker content
- `tests/*` — unit and integration tests

---

## 4. Data model

### Tables

#### `tracker_entries`
Stores one saved value per metric per week.

Fields:
- `id`
- `plan_slug`
- `metric_key`
- `week_index`
- `value`
- `updated_at`

Constraint:
- unique on `(plan_slug, metric_key, week_index)`

#### `weekly_notes`
Stores one note per week.

Fields:
- `id`
- `plan_slug`
- `week_index`
- `note`
- `updated_at`

Constraint:
- unique on `(plan_slug, week_index)`

### Plan identifiers
We will use stable machine-readable keys:
- plan slug example: `golf-fitness-v1`
- metric key example: `shoulder_turn_r_deg`

---

## 5. Endpoints

All app routes will live under the `/golf` prefix.

### 5.1 Page routes

#### `GET /golf/`
Returns the main HTML page.

**Response:**
- `200 text/html`
- rendered `golf_plan.html`

#### `GET /golf/healthz`
Basic runtime health check.

**Response body:**
```json
{
  "status": "ok"
}
```

---

### 5.2 Plan data routes

#### `GET /golf/api/plan`
Returns static plan metadata needed by the frontend.

**Response body:**
```json
{
  "plan_slug": "golf-fitness-v1",
  "title": "Golf Fitness Plan",
  "metrics": [
    {
      "key": "shoulder_turn_r_deg",
      "label": "Shoulder Turn (R)",
      "unit": "deg"
    }
  ],
  "weeks": 12,
  "workouts": []
}
```

Notes:
- exact plan content can be expanded later
- v1 only needs enough structure for rendering the page and tracker

---

### 5.3 Progress routes

#### `GET /golf/api/progress?plan=golf-fitness-v1`
Returns all saved tracker values for a plan.

**Request query params:**
- `plan` — required plan slug

**Response body:**
```json
{
  "plan_slug": "golf-fitness-v1",
  "entries": [
    {
      "metric_key": "shoulder_turn_r_deg",
      "week_index": 0,
      "value": "78",
      "updated_at": "2026-03-18T20:15:00Z"
    }
  ]
}
```

#### `PUT /golf/api/progress`
Creates or updates a single tracker entry.

**Request body:**
```json
{
  "plan_slug": "golf-fitness-v1",
  "metric_key": "shoulder_turn_r_deg",
  "week_index": 0,
  "value": "78"
}
```

**Response body:**
```json
{
  "ok": true,
  "entry": {
    "plan_slug": "golf-fitness-v1",
    "metric_key": "shoulder_turn_r_deg",
    "week_index": 0,
    "value": "78",
    "updated_at": "2026-03-18T20:15:00Z"
  }
}
```

---

### 5.4 Notes routes

#### `PUT /golf/api/weekly-note`
Creates or updates a weekly note.

**Request body:**
```json
{
  "plan_slug": "golf-fitness-v1",
  "week_index": 0,
  "note": "Felt better hip rotation this week"
}
```

**Response body:**
```json
{
  "ok": true,
  "note": {
    "plan_slug": "golf-fitness-v1",
    "week_index": 0,
    "note": "Felt better hip rotation this week",
    "updated_at": "2026-03-18T20:15:00Z"
  }
}
```

#### Optional companion route: `GET /golf/api/weekly-notes?plan=golf-fitness-v1`
If we want notes fetched separately instead of bundling them into the progress payload.

**Response body:**
```json
{
  "plan_slug": "golf-fitness-v1",
  "notes": [
    {
      "week_index": 0,
      "note": "Felt better hip rotation this week",
      "updated_at": "2026-03-18T20:15:00Z"
    }
  ]
}
```

For v1, either of these is acceptable:
- keep notes separate
- include notes in the main progress response

---

## 6. Frontend behavior to implement

### UI responsibilities
- render the workout plan page
- render tracker rows/columns from structured plan data
- load existing server-side progress on page load
- save edits with debounce on input/blur
- display save state:
  - saving
  - saved
  - failed

### Client-side state that stays local
- open/closed accordion state
- scroll position
- temporary unsaved input state during debounce window

---

## 7. Deployment files needed

### Required deployment files
- `docker-compose.yml`
- `.env`
- `backend/Dockerfile`
- `backend/requirements.txt`

### Compose requirements
The compose file must define:
- service `golf-web`
- container port exposed internally
- named volume for `/data`
- connection to shared `proxy` network
- Traefik labels for:
  - host `kittenserver-1.taild4e01a.ts.net`
  - path prefix `/golf`
  - strip-prefix middleware if needed
  - service port mapping to the FastAPI app

### Persistent storage
A named Docker volume is required, for example:
- `golf_workout_data`

This volume will store:
- `/data/golf.db`

---

## 8. Environment/configuration values

Expected configuration values:
- `APP_PORT`
- `DATABASE_URL` or `SQLITE_PATH`
- `PLAN_SLUG`
- optional app base path such as `/golf`

Example concerns:
- FastAPI must be aware that the app is served behind a path prefix
- static asset and API URLs should resolve correctly under `/golf`

---

## 9. Testing outline

### Unit tests
- upsert tracker entry
- fetch tracker entries by plan slug
- upsert weekly note
- validate supported metric keys

### Integration tests
- `GET /golf/` returns HTML
- `GET /golf/api/plan` returns plan data
- `PUT /golf/api/progress` persists a value
- `GET /golf/api/progress` returns saved values
- `PUT /golf/api/weekly-note` persists a note

---

## 10. Implementation phases

### Phase 1 — App skeleton
- create FastAPI project
- add template/static serving
- add Dockerfile and Compose setup
- route the app through Traefik at `/golf`

### Phase 2 — Content migration
- move HTML into `templates/golf_plan.html`
- move CSS into `static/styles.css`
- move JS into `static/app.js`
- extract structured workout/metric data into `data/golf_plan.json`

### Phase 3 — Persistence
- add SQLite models and DB setup
- implement progress and notes endpoints
- replace `localStorage` persistence with API calls

### Phase 4 — Validation and deploy
- add tests
- verify persistence across refresh and container restart
- deploy to kittenserver

---

## 11. Deliverables

The completed v1 implementation should include:
- one deployable FastAPI service
- migrated page template/assets
- SQLite persistence for tracker values and notes
- documented API payloads
- Docker Compose deployment files
- tests for page and data APIs

---

## 12. Decisions carried forward from the design document
- **Framework:** FastAPI
- **Frontend:** server-rendered HTML + vanilla JS
- **Persistence:** SQLite on Docker volume
- **Deployment shape:** one container
- **Routing:** existing Tailscale hostname under `/golf`
- **Security:** rely on Tailscale network access for v1
- **Transport:** HTTP on Tailscale for initial rollout

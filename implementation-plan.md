# Golf Workout App Implementation Plan

## Objective
Implement the golf workout site as a small private web app deployed on kittenserver at `/golf/`, using a single FastAPI service, SQLite persistence, and the existing Docker + Traefik deployment model.

This plan expands `implementation-outline.md` into a concrete work breakdown with milestones, deliverables, sequencing, and acceptance criteria.

---

## 1. Delivery goals

By the end of this work, we should have:
- a FastAPI application that serves the workout site at `/golf/`
- the current `golf_workout_plan.html` split into maintainable template/static files
- structured workout and tracker data loaded from a dedicated data file
- server-side persistence for tracker values and weekly notes
- Docker deployment artifacts compatible with kittenserver
- tests covering the core page and API behavior
- deployment and verification instructions

---

## 2. Workstreams

The implementation breaks down into six workstreams:

1. **Project scaffolding and deployment setup**
2. **Frontend/content migration**
3. **Structured data model for the workout plan**
4. **Persistence and API implementation**
5. **Testing and validation**
6. **Deployment and operational handoff**

Each workstream is described below with tasks, outputs, dependencies, and acceptance criteria.

---

## 3. Workstream 1 — Project scaffolding and deployment setup

### Goal
Create the project structure and deployment foundation so the app can run locally and on kittenserver.

### Tasks

#### 1.1 Create the repository/app layout
Create the initial file tree:

```text
apps/golf-workout/
  docker-compose.yml
  .env.example
  README.md
  backend/
    Dockerfile
    requirements.txt
    app/
      __init__.py
      main.py
      db.py
      models.py
      schemas.py
      plan_loader.py
      config.py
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
      conftest.py
```

#### 1.2 Add Python dependency management
Define backend dependencies in `backend/requirements.txt`.

Expected packages:
- `fastapi`
- `uvicorn`
- `jinja2`
- `sqlmodel` or `sqlalchemy`
- `pydantic`
- `pytest`
- `httpx`

#### 1.3 Create the FastAPI app skeleton
Implement a minimal `main.py` that:
- creates the FastAPI app
- mounts static files
- configures Jinja templates
- serves `GET /golf/`
- serves `GET /golf/healthz`

#### 1.4 Add application configuration
Create `config.py` for:
- app base path (`/golf`)
- DB path
- plan slug
- template/static path config if needed

#### 1.5 Build the container image
Create `backend/Dockerfile` to:
- install dependencies
- copy application code
- run `uvicorn`

#### 1.6 Define Docker Compose service
Create `docker-compose.yml` with:
- `golf-web` service
- named volume for `/data`
- `proxy` network attachment
- Traefik labels for host + `/golf` path routing

#### 1.7 Create environment templates
Provide `.env.example` documenting expected variables.

### Deliverables
- working app skeleton
- Dockerfile
- Compose file
- environment template
- app boots locally

### Dependencies
None.

### Acceptance criteria
- the app starts locally in Docker
- `GET /golf/healthz` returns success
- `GET /golf/` returns placeholder HTML
- Compose config clearly defines volume, network, and Traefik labels

---

## 4. Workstream 2 — Frontend/content migration

### Goal
Move the existing single-file HTML page into maintainable template and static asset files without regressing visible behavior.

### Tasks

#### 2.1 Inventory current HTML responsibilities
Review `golf_workout_plan.html` and identify:
- page sections
- inline styles
- inline JavaScript
- embedded data structures
- `localStorage` behavior
- accordion behavior
- tracker rendering logic

#### 2.2 Create `templates/golf_plan.html`
Move the page markup into a Jinja template.

Template responsibilities:
- page shell
- high-level content sections
- placeholders for plan data bootstrapping if needed
- references to CSS and JS using `/golf/static/...` compatible paths

#### 2.3 Extract CSS to `static/styles.css`
Move inline CSS into a standalone stylesheet.

Required cleanup:
- preserve visual appearance
- organize rules by section/component
- remove duplicated or dead styles where safe
- ensure styles work correctly when served from the app prefix

#### 2.4 Extract JavaScript to `static/app.js`
Move inline JS into a standalone script.

Responsibilities:
- accordion behavior
- plan rendering
- tracker rendering
- API fetch/save functions
- save state indicators

#### 2.5 Replace page-local persistence assumptions
Identify and remove `localStorage` as the primary source of truth.

During migration:
- UI state may still use local-only behavior where appropriate
- tracker data loading/saving should be refactored to call the API layer

#### 2.6 Verify parity with current behavior
Compare migrated output against `golf_workout_plan.html` for:
- content presence
- layout
- basic interactivity
- tracker rendering

### Deliverables
- `templates/golf_plan.html`
- `static/styles.css`
- `static/app.js`
- migrated page behavior with no major regressions

### Dependencies
- Workstream 1 app skeleton

### Acceptance criteria
- the page renders from FastAPI
- styles and scripts load correctly under `/golf/`
- current interactive behavior still works
- there is no remaining inline CSS/JS unless intentionally retained for a small bootstrapping variable block

---

## 5. Workstream 3 — Structured workout plan data

### Goal
Separate workout content and tracker metadata from rendering logic so the app is easier to maintain and extend.

### Tasks

#### 3.1 Define the plan data shape
Design the schema for `app/data/golf_plan.json`.

It should cover at least:
- `plan_slug`
- plan title/description
- week count
- tracker metrics
- workout phases/days/sections
- labels/units/help text where useful

Example top-level shape:

```json
{
  "plan_slug": "golf-fitness-v1",
  "title": "Golf Fitness Plan",
  "weeks": 12,
  "metrics": [],
  "workouts": []
}
```

#### 3.2 Define stable metric keys
Convert display labels into stable machine keys.

Examples:
- `shoulder_turn_r_deg`
- `shoulder_turn_l_deg`
- `thoracic_rotation_r`
- `single_leg_balance_r_sec`

#### 3.3 Extract workout/tracker data from the current HTML/JS
Move structured content into `golf_plan.json`.

Keep in the template only:
- long-form static copy that is better expressed as HTML
- simple page framing content if not worth data-modeling yet

#### 3.4 Implement plan loading utility
Create `plan_loader.py` to:
- load the JSON file
- validate required fields
- expose helper functions for API and page rendering

#### 3.5 Wire plan data into the template/API
Ensure plan data is available to:
- `GET /golf/`
- `GET /golf/api/plan`
- frontend rendering code

### Deliverables
- structured `golf_plan.json`
- plan loader utility
- stable metric keys used by UI/API/DB

### Dependencies
- Workstream 2 content inventory

### Acceptance criteria
- tracker and workout content can render from structured data
- no tracker row depends on display labels as DB keys
- plan metadata is available through the plan API

---

## 6. Workstream 4 — Persistence and API implementation

### Goal
Add server-side persistence for tracker entries and weekly notes using SQLite.

### Tasks

#### 4.1 Implement DB configuration
Create `db.py` to:
- initialize SQLite engine
- create DB sessions
- create tables at startup or via an init routine

DB location:
- `/data/golf.db`

#### 4.2 Implement DB models
Create `models.py` with tables:
- `tracker_entries`
- `weekly_notes`

Constraints:
- unique `(plan_slug, metric_key, week_index)` for tracker values
- unique `(plan_slug, week_index)` for notes

#### 4.3 Implement request/response schemas
Create `schemas.py` for:
- `PlanResponse`
- `ProgressEntryUpsertRequest`
- `ProgressEntryResponse`
- `ProgressListResponse`
- `WeeklyNoteUpsertRequest`
- `WeeklyNoteResponse`

#### 4.4 Implement plan endpoint
Add:
- `GET /golf/api/plan`

This should return:
- plan slug
- title
- metrics
- week count
- workout metadata needed by the frontend

#### 4.5 Implement progress read endpoint
Add:
- `GET /golf/api/progress?plan=...`

Behavior:
- validate plan slug
- return all saved entries for the plan
- optionally include notes if we want a single hydration call

#### 4.6 Implement progress upsert endpoint
Add:
- `PUT /golf/api/progress`

Behavior:
- validate payload
- validate metric key against plan metadata
- insert or update the matching entry
- return the saved row with timestamp

#### 4.7 Implement weekly note upsert endpoint
Add:
- `PUT /golf/api/weekly-note`

Behavior:
- validate plan slug
- insert or update the note for the week
- return the saved note with timestamp

#### 4.8 Decide note retrieval shape
Choose one of the following and implement consistently:
- include notes in `GET /golf/api/progress`
- add `GET /golf/api/weekly-notes?plan=...`

Recommendation:
- include notes in the progress payload if the frontend always needs them on load

#### 4.9 Implement frontend API integration
Update `static/app.js` to:
- fetch the plan definition
- fetch saved progress on page load
- hydrate tracker inputs and notes
- debounce writes to progress/note endpoints
- show `saving`, `saved`, or `failed`

#### 4.10 Define error handling behavior
Handle at least:
- invalid plan slug
- invalid metric key
- missing/empty payloads
- SQLite or write errors
- network failures in the browser

### Deliverables
- SQLite-backed persistence layer
- working JSON APIs
- frontend autosave connected to server persistence

### Dependencies
- Workstream 1 app skeleton
- Workstream 3 plan data model

### Acceptance criteria
- editing a tracker value persists to SQLite
- refreshing the page reloads saved values
- weekly notes persist and reload
- invalid metric keys are rejected cleanly
- the browser shows a non-blocking save state

---

## 7. Workstream 5 — Testing and validation

### Goal
Ensure the app works correctly, especially around persistence and route behavior.

### Tasks

#### 5.1 Test setup
Create `tests/conftest.py` with:
- test app fixture
- temporary SQLite DB fixture
- seeded plan fixture if needed

#### 5.2 Unit tests for persistence behavior
Add tests for:
- tracker upsert creates a new row
- tracker upsert updates an existing row
- weekly note upsert creates a row
- weekly note upsert updates an existing row
- invalid metric keys are rejected

#### 5.3 Integration tests for page and APIs
Add tests for:
- `GET /golf/` returns HTML
- `GET /golf/healthz` returns success
- `GET /golf/api/plan` returns expected structure
- `PUT /golf/api/progress` persists a value
- `GET /golf/api/progress` returns saved values
- `PUT /golf/api/weekly-note` persists a note

#### 5.4 Local manual QA checklist
Verify manually:
- page loads correctly under `/golf/`
- styles and JS load correctly with the path prefix
- edits survive refresh
- edits survive app restart
- app behavior is acceptable on a second device/browser session

#### 5.5 Optional smoke test script
Optionally add a lightweight script or README commands for:
- health check
- sample progress write
- sample progress read

### Deliverables
- automated test suite
- manual QA checklist
- confidence that the core user flow works

### Dependencies
- Workstreams 2–4

### Acceptance criteria
- all tests pass locally
- manual persistence flow succeeds end-to-end
- route prefix issues are resolved before deployment

---

## 8. Workstream 6 — Deployment and operational handoff

### Goal
Package the app for kittenserver deployment and document how to operate it.

### Tasks

#### 6.1 Finalize deployment files
Ensure the deployment bundle includes:
- `docker-compose.yml`
- `.env.example`
- `backend/Dockerfile`
- `backend/requirements.txt`
- any runtime instructions in `README.md`

#### 6.2 Configure Traefik labels
Verify labels support:
- host `kittenserver-1.taild4e01a.ts.net`
- path prefix `/golf`
- strip-prefix behavior if the app expects root paths internally
- correct service port

#### 6.3 Verify volume and network usage
Confirm:
- named volume persists `/data/golf.db`
- service joins the shared `proxy` network

#### 6.4 Add deployment instructions
Document steps to:
- copy files to `~/apps/golf-workout`
- create/update `.env`
- start the stack with Compose
- verify health and route behavior

#### 6.5 Add backup guidance
Document minimum backup needs:
- app directory
- SQLite DB volume contents

#### 6.6 Add operational notes
Document:
- where the DB file lives
- how to inspect logs
- how to restart the service
- how to test the health endpoint
- limitations of v1 security model

### Deliverables
- deployment-ready app bundle
- operator instructions
- backup guidance

### Dependencies
- Workstreams 1–5 complete

### Acceptance criteria
- app can be deployed with the provided files only
- route works from a Tailscale-connected device
- persisted data survives container restart

---

## 9. Recommended implementation order

The work should be done in this sequence:

### Milestone 1 — Running shell app
Complete:
- Workstream 1
- basic `GET /golf/`
- basic `GET /golf/healthz`

### Milestone 2 — Migrated UI
Complete:
- Workstream 2
- initial static/template migration
- no persistence yet or temporary placeholder wiring

### Milestone 3 — Structured plan model
Complete:
- Workstream 3
- plan data file and plan API

### Milestone 4 — Persistence wired end-to-end
Complete:
- Workstream 4
- tracker and notes saved to SQLite
- frontend autosave integrated

### Milestone 5 — Tested and deployable
Complete:
- Workstream 5
- Workstream 6
- final deployment docs and checks

---

## 10. Detailed task breakdown by file

## `backend/app/main.py`
Implement:
- FastAPI app creation
- template and static mounting
- root page route under `/golf/`
- health endpoint
- plan endpoint
- progress read/write endpoints
- notes endpoint
- startup DB initialization

## `backend/app/config.py`
Implement:
- environment-based settings
- app base path
- DB path
- plan slug

## `backend/app/db.py`
Implement:
- SQLite engine creation
- session dependency
- table init helper

## `backend/app/models.py`
Implement:
- `TrackerEntry`
- `WeeklyNote`

## `backend/app/schemas.py`
Implement:
- request schemas for progress and notes
- response schemas for plan, progress, and notes

## `backend/app/plan_loader.py`
Implement:
- load JSON from `data/golf_plan.json`
- validate required keys
- helper to get valid metric keys

## `backend/app/data/golf_plan.json`
Populate:
- plan metadata
- tracker metrics
- workout definitions

## `backend/app/templates/golf_plan.html`
Implement:
- migrated page markup
- hooks for JS hydration
- references to static assets

## `backend/app/static/styles.css`
Implement:
- extracted and cleaned CSS

## `backend/app/static/app.js`
Implement:
- plan fetch
- progress fetch
- UI render/hydration
- autosave logic
- status feedback

## `backend/tests/conftest.py`
Implement:
- test app/db fixtures

## `backend/tests/test_pages.py`
Implement:
- page + health tests

## `backend/tests/test_progress_api.py`
Implement:
- progress read/write tests
- metric validation tests

## `backend/tests/test_notes_api.py`
Implement:
- note upsert/read tests

## `docker-compose.yml`
Implement:
- service definition
- volume
- network
- Traefik labels

## `README.md`
Document:
- local run
- test commands
- deployment steps
- operational notes

---

## 11. Risks and mitigation

### Risk 1 — Path-prefix bugs under `/golf`
Static files, fetch calls, and links may break if they assume `/`.

**Mitigation:**
- define a single app base path in config/template
- test all asset and API paths under `/golf/`
- add integration coverage for prefixed routes

### Risk 2 — Content/data extraction becomes messy
The original HTML may mix rendering logic and content heavily.

**Mitigation:**
- first preserve behavior
- then move structured data in a second pass
- keep long-form prose in the template if extracting it adds complexity without clear value

### Risk 3 — SQLite concurrency edge cases
Autosave may produce repeated writes.

**Mitigation:**
- debounce client writes
- keep write payloads small
- use straightforward upsert logic

### Risk 4 — Save failures degrade UX
The user may think a value is saved when it is not.

**Mitigation:**
- visibly show saving/saved/failed state
- do not silently swallow API errors
- keep the typed value in the input for retry

### Risk 5 — Deployment mismatch with existing Traefik setup
Traefik rules may need to match the existing pattern exactly.

**Mitigation:**
- mirror the existing `meal-planner` label structure
- validate with health and route checks before final handoff

---

## 12. Definition of done

This project is done when all of the following are true:
- `GET /golf/` serves the workout app through FastAPI
- the original single-file HTML has been split into template/CSS/JS files
- workout and metric definitions are stored in a structured data file
- tracker entries persist to SQLite on a Docker volume
- weekly notes persist to SQLite
- page reload restores saved values from the server
- tests cover the core routes and persistence behavior
- the app is deployable via Docker Compose behind the existing Traefik instance
- deployment and backup instructions are documented

---

## 13. Suggested execution checklist

### Setup
- [ ] Create app directory structure
- [ ] Add FastAPI skeleton
- [ ] Add Dockerfile and Compose file
- [ ] Add config and environment template

### Migration
- [ ] Move HTML into Jinja template
- [ ] Move CSS into stylesheet
- [ ] Move JS into app script
- [ ] Verify visual parity

### Data modeling
- [ ] Define plan JSON schema
- [ ] Extract metrics and workouts into JSON
- [ ] Implement plan loader
- [ ] Expose `GET /golf/api/plan`

### Persistence
- [ ] Implement DB engine/session setup
- [ ] Implement models and schemas
- [ ] Implement progress read/write routes
- [ ] Implement note write route
- [ ] Wire frontend fetch and autosave

### Testing
- [ ] Add fixtures
- [ ] Add page tests
- [ ] Add progress API tests
- [ ] Add notes API tests
- [ ] Run manual QA against the prefixed route

### Deployment
- [ ] Finalize Traefik labels
- [ ] Verify Docker volume persistence
- [ ] Document deployment steps
- [ ] Document backup steps

---

## 14. Final recommendation

Implement this in two passes:

### Pass 1 — preserve and ship
Focus on:
- app skeleton
- migrated template/static files
- basic plan data extraction
- SQLite persistence
- deployment readiness

### Pass 2 — clean and extend
After the hosted version is working, improve:
- deeper content normalization
- richer validation
- optional export/import
- optional auth
- optional progress charts

This sequencing keeps the project small, reduces migration risk, and gets the app into a usable deployed state quickly while leaving room for cleanup and future growth.

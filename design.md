# Golf Workout Site Design

## Summary

Convert `golf_workout_plan.html` into a small private web app deployed on **kittenserver** using the same Docker + Traefik pattern already used by `meal-planner`.

The recommended solution is:

- **Frontend:** server-rendered HTML plus static CSS/vanilla JavaScript
- **Backend:** lightweight **FastAPI** app
- **Persistence:** **SQLite** stored on a Docker volume mounted at `/data`
- **Routing:** exposed through existing **Traefik** only on the Tailscale hostname
- **Access pattern:** `http://kittenserver-1.taild4e01a.ts.net/golf/`

This keeps the app operationally consistent with the current server, minimizes moving parts, and adds reliable server-side persistence for progress tracking.

---

## What I reviewed

### Current app behavior in `golf_workout_plan.html`
The current file is already a strong base for a private site:

- mostly static content
- dynamic workout table generation in JavaScript
- accordion behavior for workouts
- tracker grid for weekly metrics
- current persistence via `localStorage`

The main thing it is missing for hosted use is **server-side persistence**.

### Current `kittenserver` setup
The server already has:

- Docker Compose based deployments
- a shared `proxy` Docker network
- Traefik listening on ports `80` and `443`
- an existing app (`meal-planner`) routed by Traefik labels
- a Tailscale-accessible hostname: `kittenserver-1.taild4e01a.ts.net`

That means the lowest-risk deployment path is to add a second app stack that follows the same pattern.

---

## Goals

1. Turn the HTML file into a maintainable private website.
2. Make it reachable from devices on your Tailscale network.
3. Persist workout tracker data on the server.
4. Keep the stack simple enough to operate casually on a home/personal server.
5. Leave room for future additions like notes, completed workouts, auth, backups, and multiple plans.

## Non-goals for the first version

- public internet exposure
- complex SPA frontend
- multi-user account management
- heavy database infrastructure
- real-time collaboration

---

## Proposed architecture

```text
Browser on Tailscale
    |
    v
Traefik on kittenserver (:80)
    |
    v
golf-web container
    |
    +-- serves HTML/CSS/JS
    +-- exposes JSON API for tracker data
    |
    v
SQLite database on mounted volume (/data/golf.db)
```

### Deployment model
Create a new app directory:

```text
~/apps/golf-workout/
  docker-compose.yml
  .env
  backend/
    Dockerfile
    app/
      main.py
      templates/
        golf_plan.html
      static/
        styles.css
        app.js
      data/
        golf_plan.json
      db.py
      models.py
      schemas.py
```

A simpler variant is possible with one container only, and that is what I recommend for v1.

---

## Recommended implementation

## 1) Application shape
Use a **single FastAPI container** that does all of the following:

- serves the HTML page
- serves static assets
- exposes tracker API endpoints
- writes to SQLite

This avoids splitting a tiny app into separate frontend/backend containers before there is a real need.

### Why this shape works well here
Your current page is not a SPA. It is a content-heavy document with a little interactivity and a small persistence need. A single service is the most proportionate solution.

---

## 2) Frontend design

### Structure
Refactor `golf_workout_plan.html` into:

- `templates/golf_plan.html` for markup
- `static/styles.css` for CSS
- `static/app.js` for accordions, tracker rendering, autosave
- optional `data/golf_plan.json` for structured workout content

### Rendering approach
Use **server-rendered HTML** for the shell page and optionally inject plan data into the template.

There are two good ways to model the workout content:

#### Option A — keep most content directly in template/JS
- Fastest migration
- Lower initial refactor cost
- Harder to evolve later

#### Option B — move workout definitions into JSON
- Cleaner separation of content from code
- Easier to edit or add more plans later
- Slightly more implementation work now

### Decision
**Choose Option B: move workout definitions and tracker metric definitions into structured JSON or Python data structures.**

### Why
The current HTML file already contains a lot of structured data hidden inside JavaScript arrays. Once this becomes a hosted app, separating data from behavior will make it much easier to:

- edit exercises
- add new programs
- test rendering
- reuse the same frontend for future plans

That said, the long-form hero/overview/reference copy can stay in the template in v1.

---

## 3) Persistence design

### What should be stored on the server
For the first version, persist:

- tracker cell values
- optional freeform notes per week
- timestamps for updates

### What should remain client-side only
Keep these as browser-only state:

- which accordion panels are open
- scroll position
- active section highlight
- temporary unsaved input state before debounce flush

### Storage engine
Use **SQLite** stored at:

```text
/data/golf.db
```

inside the container, backed by a named Docker volume.

### Database schema
A minimal schema:

```sql
CREATE TABLE tracker_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_slug TEXT NOT NULL,
  metric_key TEXT NOT NULL,
  week_index INTEGER NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(plan_slug, metric_key, week_index)
);

CREATE TABLE weekly_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_slug TEXT NOT NULL,
  week_index INTEGER NOT NULL,
  note TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(plan_slug, week_index)
);
```

### Why text values
The current tracker mixes:

- numbers
- qualitative values (`Easy`, `Moderate`, `Difficult`)
- pass/fail style fields
- notes

So `TEXT` is the right first schema. Numeric normalization can be added later if you want charts.

---

## 4) API design

### Endpoints
Recommended endpoints:

- `GET /golf/api/plan` → returns plan metadata and metric definitions
- `GET /golf/api/progress?plan=golf-fitness-v1` → returns saved tracker values
- `PUT /golf/api/progress` → upserts one tracker entry
- `PUT /golf/api/weekly-note` → upserts one note
- `GET /golf/healthz` → health check for container/runtime

### Request/response examples

#### `PUT /golf/api/progress`
```json
{
  "plan_slug": "golf-fitness-v1",
  "metric_key": "shoulder_turn_r_deg",
  "week_index": 0,
  "value": "78"
}
```

#### `GET /golf/api/progress?plan=golf-fitness-v1`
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

### Frontend save behavior
Use debounced autosave:

- user edits a cell
- value is updated in UI immediately
- JS waits ~400–800 ms after typing stops or saves on blur
- request is sent to API
- UI shows a subtle saved/error indicator

This preserves the feel of the current page while making persistence real.

---

## 5) Routing and Tailscale exposure

### Recommended route
Expose the app at:

```text
http://kittenserver-1.taild4e01a.ts.net/golf/
```

through Traefik labels on the new container.

### Why path prefix instead of a new hostname
Two reasonable options exist:

#### Option A — path prefix
`/golf`

#### Option B — dedicated hostname
`golf.kittenserver...` or another local name

### Decision
**Choose Option A: path prefix `/golf`.**

### Why
- It matches the existing `meal-planner` deployment pattern.
- It avoids extra hostname/DNS/Tailscale naming work.
- It is the fastest path to a working private app.
- It keeps everything behind the same known Tailscale host.

If this app grows later, moving to a dedicated hostname is straightforward.

### Traefik label pattern
Model it after `meal-planner`, e.g.:

- `traefik.enable=true`
- `traefik.docker.network=proxy`
- router rule for host `kittenserver-1.taild4e01a.ts.net` and path prefix `/golf`
- strip prefix middleware for `/golf`
- service port pointing at the FastAPI container port

---

## 6) Authentication and access control

There are multiple reasonable approaches.

### Option A — no app auth, rely on Tailscale network membership
- simplest
- best for personal use
- lowest friction

### Option B — add app-level login
- stronger isolation if multiple tailnet users exist
- more complexity
- more UI and secret management

### Decision
**Choose Option A for v1: rely on Tailscale access plus normal server account hygiene.**

### Why
You asked for access on the local Tailscale network, and the current server is already being used as a private internal host. For a single-user or trusted-tailnet deployment, app auth adds more complexity than value.

### Explicit caveat
If other people on the tailnet should not see or edit the tracker, add authentication in v2.

Good upgrade paths later:

- Traefik forward auth
- Tailscale identity-aware access pattern
- simple password gate
- app login with sessions

---

## 7) HTTPS decision

### Current observed state
Your current reverse proxy responds on HTTP for the Tailscale host, but HTTPS returned `404` in the observed checks.

### Options

#### Option A — HTTP only inside Tailscale for now
- simplest
- consistent with current reality

#### Option B — make Traefik serve HTTPS for the tailnet hostname
- better transport security
- more setup work

### Decision
**Choose Option A for initial rollout: HTTP on Tailscale only.**

### Why
- It matches what is already known to work.
- It avoids introducing certificate work before the app itself exists.
- Tailscale already provides network-level access control.

### Follow-up recommendation
Plan a later improvement to enable HTTPS once the app is stable.

---

## 8) Backup and durability

### Persistence mechanism
Use a named Docker volume, for example:

```text
golf_workout_data
```

mounted to `/data`.

### Backup plan
At minimum, back up:

- the app directory `~/apps/golf-workout`
- the SQLite database volume contents

### Recommended practical backup options

#### Simple option
Nightly cron job on kittenserver that copies `/var/lib/docker/volumes/<volume>/_data/golf.db` to a timestamped backup folder.

#### Better option
Periodic export to:

- another machine on the tailnet
- external disk
- cloud backup target

### Optional feature
Add a manual export endpoint or admin button later:

- `GET /golf/api/export` → JSON or CSV

---

## 9) Data model details

## Plan identity
Use a stable slug, e.g.:

```text
golf-fitness-v1
```

This matters because it gives you a clean migration path if you later create:

- `golf-fitness-v2`
- `off-season-power-v1`
- `return-to-play-v1`

## Metric keys
Do not use the display labels as primary keys. Use stable machine keys like:

- `shoulder_turn_r_deg`
- `shoulder_turn_l_deg`
- `thoracic_rotation_r`
- `thoracic_rotation_l`
- `single_leg_balance_r_sec`
- `single_leg_balance_l_sec`
- `bodyweight_squat_reps_min`
- `push_up_reps_30s`
- `side_plank_r_sec`
- `side_plank_l_sec`
- `broad_jump_distance`
- `med_ball_throw_r`
- `med_ball_throw_l`
- `hip_90_90_r`
- `hip_90_90_l`
- `hip_hinge_wall_test`
- `notes`

This prevents accidental data loss if you rename labels in the UI.

---

## 10) Suggested filesystem layout inside the app

```text
backend/app/
  main.py              # FastAPI app and routes
  db.py                # DB connection/session setup
  models.py            # SQLAlchemy or SQLModel tables
  schemas.py           # request/response models
  templates/
    golf_plan.html     # page shell
  static/
    styles.css         # moved from inline CSS
    app.js             # tracker + accordions + fetch logic
  data/
    golf_plan.json     # workout content, metrics, labels
```

### Why keep CSS and JS separate
The current single-file HTML is convenient for prototyping, but splitting assets will make:

- diffs smaller
- testing easier
- debugging easier
- caching easier
- future editing much less painful

---

## 11) Recommended Docker Compose shape

Use a dedicated compose project under `~/apps/golf-workout`.

### Service layout
For v1:

- `golf-web` only

### Networks
Attach to:

- the app’s default internal network
- the shared `proxy` network

### Volumes
Add:

- named volume for SQLite database storage

### Why a single service
Two options are reasonable:

#### Option A — one FastAPI service
#### Option B — separate frontend and backend containers

### Decision
**Choose Option A: one service.**

### Why
- smaller operational footprint
- simpler compose file
- no internal cross-container proxying needed
- perfectly adequate for this workload

If you later add a richer frontend build pipeline, splitting services becomes more attractive.

---

## 12) Migration plan from the current HTML file

## Phase 1 — preserve behavior
- copy the existing page structure
- move CSS into `styles.css`
- move JS into `app.js`
- keep current workout rendering behavior
- replace `localStorage` tracker load/save with API-based persistence

## Phase 2 — clean up data model
- move metric definitions to structured data
- move workout phase/day definitions into JSON
- add stable metric keys

## Phase 3 — optional improvements
- weekly completion checkboxes
- note-taking per workout day
- export/import
- charts of progress over time
- lightweight auth

---

## 13) Error handling and UX expectations

The tracker should visibly handle these states:

- `saving...`
- `saved`
- `offline / failed to save`

### Recommended UX behavior
- keep the typed value in the input even if save fails
- show a small non-blocking error badge or toast
- allow retry on next blur/change
- optionally keep a temporary local draft cache for resilience

### Decision
**Use server as source of truth, with optional local draft caching only as a resilience layer.**

### Why
The point of this migration is reliable server-side storage. `localStorage` should no longer be the primary persistence layer.

---

## 14) Testing strategy

Because this is a small personal app, the test suite can also stay small and useful.

### Unit tests
Write tests for:

- tracker upsert behavior
- loading progress for a plan
- metric key validation
- note upsert behavior

### Integration tests
Write tests for:

- `GET /golf/` returns page HTML
- `PUT /golf/api/progress` persists values
- `GET /golf/api/progress` returns saved values

### Manual validation
Confirm from a Tailscale-connected device:

- page loads at `/golf/`
- tracker edits survive browser refresh
- tracker edits survive container restart
- tracker edits survive accessing from a second device

---

## 15) Operational checklist

1. Create `~/apps/golf-workout`.
2. Add FastAPI app, Dockerfile, compose file, and `.env`.
3. Attach the container to the shared `proxy` network.
4. Add Traefik labels for `Host(kittenserver-1.taild4e01a.ts.net)` with `/golf` path prefix.
5. Add named volume for `/data`.
6. Deploy with Docker Compose.
7. Verify locally on server using `curl` with the Host header.
8. Verify from another Tailscale device.
9. Back up the SQLite file.

---

## Explicit design decisions

### 1. Framework
- **Chosen:** FastAPI
- **Alternatives:** Express, Go
- **Why:** small app, simple template/API mix, easy SQLite support, quick development

### 2. Frontend architecture
- **Chosen:** server-rendered HTML + vanilla JS
- **Alternatives:** React/Vue SPA
- **Why:** current page does not need SPA complexity

### 3. Deployment shape
- **Chosen:** single app container
- **Alternatives:** separate frontend/backend containers
- **Why:** fewer moving parts for a small private app

### 4. Persistence layer
- **Chosen:** SQLite on Docker volume
- **Alternatives:** Postgres, browser-only localStorage
- **Why:** persistent, backup-friendly, trivial to operate on one server

### 5. Route shape
- **Chosen:** `/golf` path prefix on existing Tailscale hostname
- **Alternatives:** dedicated hostname
- **Why:** consistent with current Traefik deployment model and faster to ship

### 6. Security model
- **Chosen:** trust Tailscale network for v1
- **Alternatives:** app-level auth
- **Why:** lowest friction for a private internal tool

### 7. Transport security
- **Chosen:** start with HTTP over Tailscale
- **Alternatives:** immediate HTTPS
- **Why:** current setup already works this way; HTTPS can be a later hardening step

### 8. Source of truth for tracker data
- **Chosen:** server-side DB
- **Alternatives:** localStorage primary with optional sync
- **Why:** hosted app should persist independently of a single browser

### 9. Data modeling for workouts
- **Chosen:** structured plan data separated from rendering code
- **Alternatives:** keep everything hardcoded in JS
- **Why:** cleaner long-term maintenance and easier future expansion

---

## Final recommendation

Build the golf workout site as a **single-container FastAPI app** behind your existing **Traefik** setup, mounted at **`/golf`** on the existing Tailscale hostname, with **SQLite on a Docker volume** as the persistence layer.

That is the best balance of:

- simplicity
- maintainability
- durability
- consistency with your existing server setup
- room for future growth

If you want, the next step can be turning this design into an implementation plan with:

- exact file tree
- Docker Compose file
- FastAPI route skeletons
- SQLite schema
- migration steps from the current HTML file
- a deployment checklist tailored to kittenserver

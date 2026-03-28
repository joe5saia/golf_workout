# Background Questions

## Standard way to implement a webpage like `golf_workout_plan.html` as a simple private webapp

### Recommended architecture
For a page like this, the standard simple approach is:

- **Server-rendered HTML templates**
- **Plain CSS**
- **A small amount of JavaScript** for interactivity
- **A lightweight backend** to serve content and persist tracker data

This page is mostly structured content plus a few interactive features:

- collapsible sections
- expandable exercise instructions
- a progress tracker
- autosave behavior

That means it does **not** need a heavy SPA frontend by default.

### Good backend choices
A small server framework is usually enough:

- **FastAPI + Jinja2** if using Python
- **Express + EJS/Nunjucks** if using Node.js
- **Go + `html/template`** if wanting a single compiled binary

The backend should:

- serve the page
- provide the workout plan data
- expose endpoints for saving tracker values

### Persistence
For a real hosted webapp, the tracker should not rely only on `localStorage`.

Recommended:

- **SQLite** for a simple internal single-server app
- **Postgres** if multi-user scale or stronger robustness is needed

A good pattern is:

- workout/plan content stored in **JSON/YAML files** or a database
- user tracker values stored in a **database**
- optional UI-only state stored in the browser

### Standard request flow
#### Page load
1. User visits `/plan/golf`
2. Server renders the HTML template
3. Template receives workout content from JSON or DB
4. JavaScript initializes accordions and tracker inputs
5. Existing saved tracker values are loaded from the server

#### On tracker edit
When a user edits a tracker field:

- JavaScript sends a `POST`, `PUT`, or `PATCH` request to an endpoint like `/api/progress`
- the server saves:
  - user id
  - metric
  - week
  - value
  - timestamp

#### On revisit
Saved values are read from the database and rendered back into the page, so they survive:

- browser restarts
- cache clearing
- using a different device
- system restarts

### State ownership
#### Store in the database
- tracker values
- notes
- completion status
- timestamps
- user identity

#### Fine to keep only in browser state
- whether an accordion is open
- current scroll position
- temporary unsaved input state
- active section highlighting

#### Optional `localStorage` use
`localStorage` is still useful for:

- draft values before save
- UI preferences
- last-open section

But it should not be the primary persistence layer for a server-hosted app.

### Styling approach
A standard maintainable approach is:

- move inline CSS into `/static/styles.css`
- keep a design token system using **CSS custom properties**
- use reusable classes for layout and components
- keep responsive rules in media queries

The current page already follows good styling patterns:

- theme variables in `:root`
- grid and flex layout
- component-oriented classes
- responsive breakpoints
- class-based interactive styling

### Recommended stack for this specific page
A practical default stack:

- **Caddy** or **Nginx** as a reverse proxy
- **FastAPI** or **Express** as the application server
- **SQLite** for persistence
- **HTML template + CSS + vanilla JS** on the frontend

This gives:

- simple deployment
- good maintainability
- real persistence
- low complexity
- easy internal hosting

### Suggested file structure
Example:

```text
app/
  main.py
  templates/
    golf_plan.html
  static/
    styles.css
    app.js
  data/
    golf_plan.json
  db/
    app.db
```

Or in Node:

```text
server/
  app.js
views/
  golf-plan.ejs
public/
  styles.css
  app.js
data/
  golf-plan.json
db/
  app.db
```

### Hosting on a private VPN
Hosting on a private VPN changes network access, but not the basic app architecture.

Typical setup:

- app listens on localhost or an internal interface
- reverse proxy exposes it on an internal hostname
- access is restricted to VPN users

Still recommended:

- use HTTPS if practical
- add authentication if more than one person uses it
- back up the database

### Two practical options
#### Option A — simplest possible
- static HTML/CSS/JS
- served by Nginx/Caddy
- `localStorage` for tracker data

Good for:

- one user
- one browser/device
- no need for shared or backed-up data

#### Option B — standard simple webapp
- server-rendered template
- light client-side JS for interactivity
- API + SQLite/Postgres for persistence

Good for:

- reliable persistence
- multiple devices
- future growth
- better maintainability

### Recommendation
For this page, the most sensible standard implementation is:

**Server-rendered HTML + plain JavaScript + SQLite + reverse proxy on the VPN**

That keeps the simplicity of the current single-file page while adding:

- maintainable structure
- proper persistence
- multi-device access
- backup-friendly storage
- room for future features

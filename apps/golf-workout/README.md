# Golf Workout App

Private FastAPI app for the 8-week golf fitness plan, served under `/golf` and persisted to SQLite.

## Features

- FastAPI web app served at `/golf/`
- Structured workout data in `backend/app/data/golf_plan.json`
- Tracker progress and weekly notes persisted to SQLite
- Docker Compose deployment behind the shared Traefik `proxy` network
- Automated tests for the page, plan API, progress API, and notes API

## Project layout

```text
apps/golf-workout/
  docker-compose.yml
  .env.example
  backend/
    Dockerfile
    requirements.txt
    app/
    tests/
```

## Local development

### 1. Create a virtualenv and install dependencies

```bash
cd apps/golf-workout/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 2. Run the app locally

```bash
export APP_BASE_PATH=/golf
export DATABASE_URL=sqlite:///$(pwd)/local-golf.db
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Open:

- http://127.0.0.1:8000/golf/
- http://127.0.0.1:8000/golf/healthz

## Tests

```bash
cd apps/golf-workout/backend
pytest
```

## Docker

### Build and run locally with Compose

```bash
cd apps/golf-workout
cp .env.example .env
docker compose up --build
```

## Deployment on kittenserver

1. Copy the app to `~/apps/golf-workout`
2. Create or update `~/apps/golf-workout/.env`
3. Start the stack:

```bash
cd ~/apps/golf-workout
docker compose up -d --build
```

4. Verify health:

```bash
curl -H 'Host: kittenserver-1.taild4e01a.ts.net' http://127.0.0.1/golf/healthz
curl -H 'Host: kittenserver-1.taild4e01a.ts.net' http://127.0.0.1/golf/
```

## Operations

- App logs: `docker compose logs -f golf-web`
- Restart: `docker compose restart golf-web`
- Stop: `docker compose down`
- Database path in container: `/data/golf.db`
- Persisted volume: `golf_workout_data`

## Backup guidance

Minimum backup set:

- `~/apps/golf-workout`
- Docker volume data for `golf_workout_data`

Example backup command on the server:

```bash
docker run --rm -v golf_workout_data:/from -v $(pwd):/to alpine sh -c 'cd /from && tar -czf /to/golf-workout-data.tgz .'
```

## v1 limitations

- No authentication; intended for private Tailscale-only access
- SQLite is the only persistence backend
- Single-plan app with one configured plan slug

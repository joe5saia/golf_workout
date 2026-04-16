# Golf Workout App

Private FastAPI app for the 8-week golf fitness plan, served under `/golf` and persisted to SQLite.

## Features

- FastAPI web app served at `/golf/`
- Structured workout data in `backend/app/data/golf_plan.json`
- Tracker progress and weekly notes persisted to SQLite
- Kubernetes deployment behind the shared Traefik ingress controller
- Automated tests for the page, plan API, progress API, and notes API

## Project layout

```text
apps/golf-workout/
  deploy.sh
  docker-compose.yml
  k8s_migration.md
  .env.example
  backend/
    .dockerignore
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

## Container Image

The production image is built in GitHub Actions and published to GHCR:

```text
ghcr.io/joe5saia/golf-workout
```

Deployments should use a `sha-<full-git-sha>` tag rather than `latest`.

## Deployment

The app runs in Kubernetes on `kittenserver`.

| Item | Value |
|---|---|
| Source directory | `/home/saiaj/apps/golf_workout` |
| App root | `/home/saiaj/apps/golf_workout/apps/golf-workout` |
| Kubernetes manifests | `/home/saiaj/infra/k8s/apps/golf-workout` |
| Namespace | `golf-workout` |
| Deployment | `golf-workout` |
| Service | `golf-workout:8000` |
| Ingress class | `traefik` |
| Route | `http://kittenserver-1.taild4e01a.ts.net/golf/` |
| SQLite data path | `/home/saiaj/infra/k8s/data/golf-workout/golf.db` |

The namespace needs a GHCR image pull secret named `ghcr-pull` because the image
package is private:

```bash
kubectl create namespace golf-workout --dry-run=client -o yaml | kubectl apply -f -

read -rsp 'GHCR read token: ' GHCR_PAT
echo

kubectl -n golf-workout create secret docker-registry ghcr-pull \
  --docker-server=ghcr.io \
  --docker-username=joe5saia \
  --docker-password="${GHCR_PAT}" \
  --dry-run=client -o yaml | kubectl apply -f -

unset GHCR_PAT
```

Deploy the image currently recorded in the Kubernetes manifest:

```bash
cd /home/saiaj/apps/golf_workout/apps/golf-workout
./deploy.sh --skip-tests
```

Deploy a specific GHCR tag:

```bash
cd /home/saiaj/apps/golf_workout/apps/golf-workout
./deploy.sh --tag sha-<full-git-sha>
```

The script applies:

```text
/home/saiaj/infra/k8s/apps/golf-workout
```

Then it waits for rollout and validates:

- `/golf/healthz`
- `/golf/`
- `/golf/api/plan`

## Kubernetes Notes

- The container exposes port `8000` internally.
- Traefik routes requests with the configured host and `/golf` base path by default.
- SQLite is stored on a hostPath-backed persistent volume mounted at `/data`.
- The persistent volume uses `Retain` so deleting the PVC does not delete the
  database file.

Useful status commands:

```bash
kubectl -n golf-workout get deploy,pod,svc,ingress,pvc
kubectl -n golf-workout rollout status deployment/golf-workout
kubectl -n golf-workout logs deployment/golf-workout --tail=100
```

## Legacy Docker Compose Rollback

If the Kubernetes route needs to be backed out, remove the Kubernetes Ingress
and start the old Compose app:

```bash
kubectl -n golf-workout delete ingress golf-workout --ignore-not-found

cd /home/saiaj/apps/golf_workout/apps/golf-workout
docker compose up -d
```

## Operations

- App logs: `kubectl -n golf-workout logs deployment/golf-workout -f`
- Restart: `kubectl -n golf-workout rollout restart deployment/golf-workout`
- Stop Kubernetes route: `kubectl -n golf-workout delete ingress golf-workout`
- Database path in container: `/data/golf.db`
- Host data path: `/home/saiaj/infra/k8s/data/golf-workout/golf.db`

## Backup guidance

Minimum backup set:

- `/home/saiaj/apps/golf_workout`
- `/home/saiaj/infra/k8s/apps/golf-workout`
- `/home/saiaj/infra/k8s/data/golf-workout/golf.db`

Example backup command on the server:

```bash
tar -czf golf-workout-data.tgz -C /home/saiaj/infra/k8s/data golf-workout
```

## v1 limitations

- No authentication; intended for private Tailscale-only access
- SQLite is the only persistence backend
- Single-plan app with one configured plan slug

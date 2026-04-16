# Golf Workout Kubernetes Migration Runbook

This runbook describes the migration of Golf Workout from Docker Compose to the
single-node Kubernetes cluster on `kittenserver`.

The target state is:

- application source remains in `/home/saiaj/apps/golf_workout`
- Kubernetes manifests live in `/home/saiaj/infra/k8s/apps/golf-workout`
- container images are built by GitHub Actions and pushed to GHCR
- Kubernetes pulls `ghcr.io/joe5saia/golf-workout:<tag>`
- Traefik routes `/golf` through the Kubernetes Ingress provider
- SQLite data persists on a hostPath-backed persistent volume
- Docker Compose remains available as rollback until the Kubernetes route is
  validated and the old container is removed

## Current Docker State

The legacy Compose file is:

```text
/home/saiaj/apps/golf_workout/apps/golf-workout/docker-compose.yml
```

The legacy service is:

```text
golf-workout-golf-web-1
```

The current Docker volume is:

```text
golf-workout_golf_workout_data
```

The app listens on port `8000` and serves:

- `/golf/healthz`
- `/golf/`
- `/golf/api/plan`
- `/golf/api/progress`
- `/golf/api/weekly-note`

## Kubernetes Runtime

The cluster details are documented in:

```text
/home/saiaj/infra/k8s/k8s_infra.md
```

Important facts for this app:

- the node is `kittenserver`
- Traefik runs in namespace `reverse-proxy`
- the IngressClass is `traefik`
- the cluster has no default dynamic StorageClass
- this migration uses a hostPath persistent volume at
  `/home/saiaj/infra/k8s/data/golf-workout`

## GHCR Image

Images are published by:

```text
.github/workflows/golf-workout-container.yml
```

Use immutable SHA tags for deploys:

```text
ghcr.io/joe5saia/golf-workout:sha-<full-git-sha>
```

Do not use `latest` in Kubernetes.

## GHCR Pull Secret

The GHCR package is expected to be private, so namespace `golf-workout` needs an
image pull secret named `ghcr-pull`.

Create or update it with a token that can read the package:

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

Do not commit token-bearing Secret YAML.

## SQLite Data Migration

Before first Kubernetes cutover, copy the Docker database into the hostPath data
directory:

```bash
mkdir -p /home/saiaj/infra/k8s/data/golf-workout
docker cp golf-workout-golf-web-1:/data/golf.db /home/saiaj/infra/k8s/data/golf-workout/golf.db
```

For a final no-stale-write copy, stop the Docker service before copying:

```bash
cd /home/saiaj/apps/golf_workout/apps/golf-workout
docker compose stop golf-web
docker cp golf-workout-golf-web-1:/data/golf.db /home/saiaj/infra/k8s/data/golf-workout/golf.db
```

If Kubernetes validation fails, restart Docker:

```bash
cd /home/saiaj/apps/golf_workout/apps/golf-workout
docker compose up -d
kubectl -n golf-workout delete ingress golf-workout --ignore-not-found
```

## Deploy

Deploy a built GHCR image:

```bash
cd /home/saiaj/apps/golf_workout/apps/golf-workout
./deploy.sh --tag sha-<full-git-sha>
```

The script:

1. runs the backend tests unless `--skip-tests` is passed
2. checks `golf-workout/ghcr-pull`
3. applies `/home/saiaj/infra/k8s/apps/golf-workout`
4. updates the Deployment image
5. waits for rollout
6. validates `/golf/healthz`, `/golf/`, and `/golf/api/plan`

## Validate

```bash
kubectl -n golf-workout get deploy,pod,svc,ingress,pvc
kubectl -n golf-workout rollout status deployment/golf-workout

curl -sS -H 'Host: kittenserver-1.taild4e01a.ts.net' \
  http://127.0.0.1/golf/healthz

curl -sS -H 'Host: kittenserver-1.taild4e01a.ts.net' \
  http://127.0.0.1/golf/api/plan
```

Expected:

- health returns `{"status":"ok"}`
- plan API includes `"plan_slug":"golf-fitness-v1"`
- main page contains `8-Week Golf Fitness Plan`

## Rollback To Docker Compose

Use this when Kubernetes routing is broken and the app needs to return to the
known Docker deployment.

```bash
kubectl -n golf-workout delete ingress golf-workout --ignore-not-found

cd /home/saiaj/apps/golf_workout/apps/golf-workout
docker compose up -d

curl -sS -o /dev/null -w '%{http_code}\n' \
  -H 'Host: kittenserver-1.taild4e01a.ts.net' \
  http://127.0.0.1/golf/healthz
```

Optional after Docker is healthy:

```bash
kubectl -n golf-workout scale deployment/golf-workout --replicas=0
```

## Acceptance Criteria

The migration is complete when all of the following are true:

- GHCR image exists for the deployed Git SHA
- Kubernetes manifests exist in `/home/saiaj/infra/k8s/apps/golf-workout`
- namespace `golf-workout` exists
- persistent volume and claim are bound
- deployment `golf-workout` is available
- service `golf-workout` exists
- ingress `golf-workout` uses `ingressClassName: traefik`
- `/golf/healthz` returns `200`
- `/golf/api/plan` returns the plan
- `/golf/` renders the page
- Docker Compose service is stopped or removed
- README deployment docs are updated

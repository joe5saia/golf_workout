# kittenserver current setup

## Server access

- Host alias used for access: `kittenserver`
- SSH login lands in: `/home/saiaj`
- Current user: `saiaj`
- Hostname: `kittenserver`

## Running Docker containers

Current running containers:

| Name | Image | Ports | Status |
|---|---|---|---|
| `meal-planner-frontend-1` | `meal-planner-frontend` | `80/tcp` | Up |
| `meal-planner-backend-1` | `meal-planner-backend` | `8000/tcp` | Up |
| `reverse-proxy-traefik-1` | `traefik:v2.11` | `0.0.0.0:80->80/tcp`, `0.0.0.0:443->443/tcp` | Up |

There is one currently deployed web application stack:

- `meal-planner`

## Compose project locations

- Reverse proxy stack: `~/infra/reverse-proxy`
- Meal Planner app stack: `~/apps/meal-planner`

Detected compose files:

- `~/infra/reverse-proxy/docker-compose.yml`
- `~/apps/meal-planner/docker-compose.yml`

## Docker networks

Current Docker networks:

- `bridge`
- `host`
- `meal-planner_default`
- `none`
- `proxy`

The shared reverse-proxy network is:

- `proxy`

## Reverse proxy stack

Path:

- `~/infra/reverse-proxy/docker-compose.yml`

### Traefik container configuration

Service name:

- `traefik`

Image:

- `traefik:v2.11`

Restart policy:

- `unless-stopped`

Configured command arguments:

- `--providers.docker=true`
- `--providers.docker.exposedbydefault=false`
- `--entrypoints.web.address=:80`
- `--entrypoints.websecure.address=:443`
- `--api.dashboard=true`

Published host ports:

- `80:80`
- `443:443`

Mounted volume:

- `/var/run/docker.sock:/var/run/docker.sock:ro`

Attached network:

- `proxy`

### Traefik labels

Configured labels on the Traefik container:

- `traefik.enable=true`
- traefik.http.routers.traefik.rule = Host(`traefik.local`)
- `traefik.http.routers.traefik.entrypoints=web`
- `traefik.http.routers.traefik.service=api@internal`

### Reverse proxy environment

From `~/infra/reverse-proxy/.env`:

- `TRAEFIK_DASHBOARD_HOST=traefik.local`

### Reverse proxy README notes

The reverse proxy README states:

- Traefik binds host ports `80` and `443`
- App routes are discovered from Docker labels
- Dashboard route defaults to `traefik.local`

## Meal Planner stack

Path:

- `~/apps/meal-planner/docker-compose.yml`

### Services

#### backend

Build context:

- `./backend`

Restart policy:

- `unless-stopped`

Environment variables configured in compose:

- `DATABASE_URL=sqlite:////data/meal_planner.db`
- `OPENAI_API_KEY=${OPENAI_API_KEY:-}`

Volume mount:

- `meal_planner_data:/data`

Exposed container port:

- `8000`

Networks:

- `meal-planner_default`

#### frontend

Build context:

- `./frontend`

Build arg:

- `APP_PATH_PREFIX=${APP_PATH_PREFIX:-/meals}`

Restart policy:

- `unless-stopped`

Depends on:

- `backend`

Exposed container port:

- `80`

Networks:

- `meal-planner_default`
- `proxy`

### Frontend Traefik labels

Configured labels on the frontend container:

- `traefik.enable=true`
- `traefik.docker.network=proxy`
- traefik.http.routers.meal-planner.rule = Host(`kittenserver-1.taild4e01a.ts.net`) && (Path(`/meals`) || PathPrefix(`/meals/`))
- `traefik.http.routers.meal-planner.entrypoints=web`
- `traefik.http.routers.meal-planner.middlewares=meal-planner-strip`
- `traefik.http.middlewares.meal-planner-strip.stripprefix.prefixes=/meals`
- `traefik.http.services.meal-planner.loadbalancer.server.port=80`

### Meal Planner environment

From `~/apps/meal-planner/.env`:

- `APP_HOST=kittenserver-1.taild4e01a.ts.net`
- `APP_PATH_PREFIX=/meals`
- `OPENAI_API_KEY` is set

## Frontend container web server configuration

Path:

- `~/apps/meal-planner/frontend/nginx.conf`

Configured behavior:

- Nginx listens on port `80`
- Static files are served from `/usr/share/nginx/html`
- `/api/` is proxied to `http://backend:8000`
- `/docs` is proxied to `http://backend:8000/docs`
- `/openapi.json` is proxied to `http://backend:8000/openapi.json`
- `/redoc` is proxied to `http://backend:8000/redoc`
- `/` uses SPA fallback via `try_files $uri $uri/ /index.html`

## Container network attachments

### reverse-proxy-traefik-1

Attached Docker network:

- `proxy`

### meal-planner-frontend-1

Attached Docker networks:

- `meal-planner_default`
- `proxy`

### meal-planner-backend-1

Attached Docker network:

- `meal-planner_default`

## Observed routing checks

The following requests were tested from the server itself:

- `curl -H 'Host: kittenserver-1.taild4e01a.ts.net' http://127.0.0.1/meals/` → `200`
- `curl -H 'Host: kittenserver-1.taild4e01a.ts.net' http://127.0.0.1/meals/api/recipes` → `200`
- `curl -H 'Host: traefik.local' http://127.0.0.1/` → `302`
- `curl -k -H 'Host: kittenserver-1.taild4e01a.ts.net' https://127.0.0.1/meals/` → `404`

## Additional observations

- `docker ps -a` showed two stopped `hello-world` containers:
  - `mystifying_agnesi`
  - `crazy_sinoussi`
- No additional app directories were found under `~/apps` besides `meal-planner`

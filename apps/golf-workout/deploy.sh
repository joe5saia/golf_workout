#!/usr/bin/env bash
# deploy.sh — Deploy the golf workout app to kittenserver and validate the live URL.
#
# Usage:
#   ./deploy.sh [--skip-tests]
#
# Prerequisites:
#   - SSH access to kittenserver (via ~/.ssh/config alias)
#   - Tailscale connectivity to kittenserver-1.taild4e01a.ts.net
#   - rsync installed locally
#
# What this script does:
#   1. Runs the test suite locally (unless --skip-tests)
#   2. Syncs the app directory to kittenserver:~/apps/golf-workout/
#   3. Ensures .env exists on the remote (copies .env.example if missing)
#   4. Builds and restarts the Docker Compose stack
#   5. Waits for the container to become healthy
#   6. Validates /golf/healthz, /golf/, and /golf/api/plan on the live URL

set -euo pipefail

readonly REMOTE_HOST="kittenserver"
readonly REMOTE_APP_DIR="apps/golf-workout"
LOCAL_APP_DIR="$(cd "$(dirname "$0")" && pwd)"
readonly LOCAL_APP_DIR
readonly LIVE_HOST="kittenserver-1.taild4e01a.ts.net"
readonly BASE_PATH="/golf"
readonly HEALTH_RETRIES=15
readonly HEALTH_DELAY=2

# --- Helpers ----------------------------------------------------------------

info() { printf "\033[1;34m==>\033[0m %s\n" "$1"; }
ok() { printf "\033[1;32m ✓\033[0m  %s\n" "$1"; }
fail() { printf "\033[1;31m ✗\033[0m  %s\n" "$1" >&2; }
die() {
	fail "$1"
	exit 1
}

# --- Step 0: Run local tests ------------------------------------------------

if [[ "${1:-}" != "--skip-tests" ]]; then
	info "Running local test suite"
	(cd "${LOCAL_APP_DIR}/backend" && uv run pytest -q) || die "Tests failed — aborting deploy"
	ok "All tests passed"
else
	info "Skipping local tests (--skip-tests)"
fi

# --- Step 1: Sync files to kittenserver -------------------------------------

info "Syncing ${LOCAL_APP_DIR} → ${REMOTE_HOST}:~/${REMOTE_APP_DIR}/"

rsync -az --delete \
	--exclude '.venv/' \
	--exclude '.venv313/' \
	--exclude '__pycache__/' \
	--exclude '.pytest_cache/' \
	--exclude '*.pyc' \
	--exclude '.DS_Store' \
	--exclude '.env' \
	--exclude 'uv.lock' \
	--exclude '.python-version' \
	--exclude 'local-golf.db' \
	"${LOCAL_APP_DIR}/" \
	"${REMOTE_HOST}:~/${REMOTE_APP_DIR}/"

ok "Files synced"

# --- Step 2: Ensure .env exists on remote -----------------------------------

info "Ensuring .env exists on remote"

ssh "${REMOTE_HOST}" bash -s <<'REMOTE_ENV'
set -euo pipefail
cd ~/apps/golf-workout
if [[ ! -f .env ]]; then
  cp .env.example .env
  echo "Created .env from .env.example"
else
  echo ".env already exists — leaving unchanged"
fi
REMOTE_ENV

ok ".env ready"

# --- Step 3: Build and restart on remote ------------------------------------

info "Building and restarting Docker Compose stack"

ssh "${REMOTE_HOST}" bash -s <<'REMOTE_DEPLOY'
set -euo pipefail
cd ~/apps/golf-workout
docker compose up -d --build --force-recreate 2>&1
REMOTE_DEPLOY

ok "Stack restarted"

# --- Step 4: Wait for healthy container -------------------------------------

info "Waiting for container to start (up to $((HEALTH_RETRIES * HEALTH_DELAY))s)"

for i in $(seq 1 "${HEALTH_RETRIES}"); do
	# shellcheck disable=SC2029  # LIVE_HOST and BASE_PATH are intentionally expanded locally
	status=$(ssh "${REMOTE_HOST}" \
		"curl -s -o /dev/null -w '%{http_code}' -H 'Host: ${LIVE_HOST}' http://127.0.0.1${BASE_PATH}/healthz" \
		2>/dev/null || true)
	if [[ "${status}" == "200" ]]; then
		ok "Health check passed on attempt ${i}"
		break
	fi
	if [[ "${i}" -eq "${HEALTH_RETRIES}" ]]; then
		die "Health check failed after ${HEALTH_RETRIES} attempts (last status: ${status})"
	fi
	sleep "${HEALTH_DELAY}"
done

# --- Step 5: Validate live endpoints ----------------------------------------

info "Validating live endpoints on http://${LIVE_HOST}${BASE_PATH}"

validate_endpoint() {
	local path="$1"
	local expected_text="$2"
	local label="$3"

	local url="http://${LIVE_HOST}${path}"
	local body
	body=$(curl -sf --max-time 10 "${url}" 2>/dev/null) || die "${label}: GET ${url} failed"

	if echo "${body}" | grep -qi "${expected_text}"; then
		ok "${label}: ${url}"
	else
		fail "${label}: expected '${expected_text}' in response from ${url}"
		printf "    Response (first 500 chars):\n%.500s\n" "${body}" >&2
		return 1
	fi
}

errors=0
validate_endpoint "${BASE_PATH}/healthz" '"status":"ok"' "healthz" || ((errors++))
validate_endpoint "${BASE_PATH}/" "8-Week Golf Fitness Plan" "main page" || ((errors++))
validate_endpoint "${BASE_PATH}/api/plan" '"plan_slug":"golf-fitness-v1"' "plan API" || ((errors++))

if [[ "${errors}" -gt 0 ]]; then
	die "Deployment validation failed with ${errors} error(s)"
fi

echo ""
info "Deployment complete and verified ✓"
printf "    %s\n" "http://${LIVE_HOST}${BASE_PATH}/"

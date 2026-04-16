#!/usr/bin/env bash
# deploy.sh - Deploy the Golf Workout Kubernetes workload and validate the live route.

set -euo pipefail

readonly LOCAL_APP_DIR="$(cd "$(dirname "$0")" && pwd)"
readonly K8S_APP_DIR="/home/saiaj/infra/k8s/apps/golf-workout"
readonly IMAGE_REPO="ghcr.io/joe5saia/golf-workout"
readonly NAMESPACE="golf-workout"
readonly DEPLOYMENT="golf-workout"
readonly CONTAINER="golf-workout"
readonly PULL_SECRET="ghcr-pull"
readonly LIVE_HOST="kittenserver-1.taild4e01a.ts.net"
readonly BASE_PATH="/golf"
readonly HEALTH_RETRIES=20
readonly HEALTH_DELAY=3

run_checks=1
image=""

info() { printf "\033[1;34m==>\033[0m %s\n" "$1"; }
ok() { printf "\033[1;32m ✓\033[0m  %s\n" "$1"; }
fail() { printf "\033[1;31m ✗\033[0m  %s\n" "$1" >&2; }
die() {
	fail "$1"
	exit 1
}

usage() {
	cat <<EOF
Usage:
  ./deploy.sh [--skip-tests] [--image IMAGE | --tag TAG | TAG]

Examples:
  ./deploy.sh --tag sha-7bd14f9dc38c07fe34223ec4c2edd15f001cab60
  ./deploy.sh 7bd14f9dc38c07fe34223ec4c2edd15f001cab60
  ./deploy.sh --image ghcr.io/joe5saia/golf-workout:sha-7bd14f9dc38c07fe34223ec4c2edd15f001cab60

If no image or tag is provided, the image currently set in the Kubernetes
deployment manifest is used.
EOF
}

manifest_image() {
	awk '
		$1 == "image:" && $2 ~ /^ghcr\.io\/joe5saia\/golf-workout:/ {
			print $2
			exit
		}
	' "${K8S_APP_DIR}/deployment.yaml"
}

image_from_tag() {
	local tag="$1"

	if [[ "${tag}" =~ ^ghcr\.io/ ]]; then
		printf "%s\n" "${tag}"
	elif [[ "${tag}" =~ ^sha-[0-9a-f]{40}$ ]]; then
		printf "%s:%s\n" "${IMAGE_REPO}" "${tag}"
	elif [[ "${tag}" =~ ^[0-9a-f]{40}$ ]]; then
		printf "%s:sha-%s\n" "${IMAGE_REPO}" "${tag}"
	else
		die "Unsupported image tag '${tag}'. Use sha-<40-char-sha>, <40-char-sha>, or a full ghcr.io image."
	fi
}

while [[ "$#" -gt 0 ]]; do
	case "$1" in
		--skip-tests)
			run_checks=0
			shift
			;;
		--image)
			[[ "$#" -ge 2 ]] || die "--image requires a value"
			image="$2"
			shift 2
			;;
		--tag)
			[[ "$#" -ge 2 ]] || die "--tag requires a value"
			image="$(image_from_tag "$2")"
			shift 2
			;;
		-h | --help)
			usage
			exit 0
			;;
		*)
			[[ -z "${image}" ]] || die "Only one image or tag may be provided"
			image="$(image_from_tag "$1")"
			shift
			;;
	esac
done

[[ -d "${K8S_APP_DIR}" ]] || die "Kubernetes app directory not found: ${K8S_APP_DIR}"

if [[ -z "${image}" ]]; then
	image="$(manifest_image)"
	[[ -n "${image}" ]] || die "Could not find a Golf Workout image in ${K8S_APP_DIR}/deployment.yaml"
	[[ "${image}" != *"sha-REPLACE_ME"* ]] || die "Replace the placeholder image in ${K8S_APP_DIR}/deployment.yaml or pass --tag"
fi

if [[ "${run_checks}" -eq 1 ]]; then
	info "Running local test suite"
	(cd "${LOCAL_APP_DIR}/backend" && uv run --frozen pytest -q) || die "Tests failed; aborting deploy"
	ok "Local tests passed"
else
	info "Skipping local tests (--skip-tests)"
fi

command -v kubectl >/dev/null || die "kubectl is required"

info "Checking GHCR pull secret"
kubectl create namespace "${NAMESPACE}" --dry-run=client -o yaml | kubectl apply -f - >/dev/null
if ! kubectl -n "${NAMESPACE}" get secret "${PULL_SECRET}" >/dev/null 2>&1; then
	die "Missing Kubernetes secret ${NAMESPACE}/${PULL_SECRET}. Create it with a GHCR token that has package read access."
fi
ok "Pull secret exists"

info "Applying Kubernetes manifests"
kubectl apply -k "${K8S_APP_DIR}"
ok "Manifests applied"

info "Setting deployment image to ${image}"
kubectl -n "${NAMESPACE}" set image "deployment/${DEPLOYMENT}" "${CONTAINER}=${image}"
ok "Deployment image updated"

info "Waiting for rollout"
kubectl -n "${NAMESPACE}" rollout status "deployment/${DEPLOYMENT}"
ok "Rollout completed"

info "Waiting for Traefik route on ${BASE_PATH}"
for i in $(seq 1 "${HEALTH_RETRIES}"); do
	status="$(curl -s -o /dev/null -w '%{http_code}' -H "Host: ${LIVE_HOST}" "http://127.0.0.1${BASE_PATH}/healthz" 2>/dev/null || true)"
	if [[ "${status}" == "200" ]]; then
		ok "Health check passed on attempt ${i}"
		break
	fi
	if [[ "${i}" -eq "${HEALTH_RETRIES}" ]]; then
		die "Health check failed after ${HEALTH_RETRIES} attempts (last status: ${status})"
	fi
	sleep "${HEALTH_DELAY}"
done

validate_endpoint() {
	local path="$1"
	local expected_text="$2"
	local label="$3"

	local body
	body="$(curl -sf --max-time 10 -H "Host: ${LIVE_HOST}" "http://127.0.0.1${path}" 2>/dev/null)" || die "${label}: request failed"

	if grep -qi "${expected_text}" <<<"${body}"; then
		ok "${label}: http://${LIVE_HOST}${path}"
	else
		fail "${label}: expected '${expected_text}' in response from http://${LIVE_HOST}${path}"
		printf "    Response (first 500 chars):\n%.500s\n" "${body}" >&2
		return 1
	fi
}

info "Validating live endpoints"
errors=0
validate_endpoint "${BASE_PATH}/healthz" '"status":"ok"' "healthz" || ((errors++))
validate_endpoint "${BASE_PATH}/" "8-Week Golf Fitness Plan" "main page" || ((errors++))
validate_endpoint "${BASE_PATH}/api/plan" '"plan_slug":"golf-fitness-v1"' "plan API" || ((errors++))

if [[ "${errors}" -gt 0 ]]; then
	die "Deployment validation failed with ${errors} error(s)"
fi

echo ""
info "Deployment complete and verified"
printf "    %s\n" "http://${LIVE_HOST}${BASE_PATH}/"

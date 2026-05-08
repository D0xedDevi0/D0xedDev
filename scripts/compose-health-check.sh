#!/usr/bin/env bash
set -Eeuo pipefail

PROJECT_NAME="d0xeddev-app-plane"
COMPOSE_FILE="docker-compose.yml"
OPERATOR_HEALTH_URL=""
RETRIES=20
RETRY_DELAY=3

while [[ $# -gt 0 ]]; do
  case "$1" in
    --project-name)
      PROJECT_NAME="${2:-}"
      shift 2
      ;;
    --compose-file)
      COMPOSE_FILE="${2:-}"
      shift 2
      ;;
    --operator-health-url)
      OPERATOR_HEALTH_URL="${2:-}"
      shift 2
      ;;
    --retries)
      RETRIES="${2:-20}"
      shift 2
      ;;
    --retry-delay)
      RETRY_DELAY="${2:-3}"
      shift 2
      ;;
    *)
      echo "Unknown flag: $1" >&2
      exit 2
      ;;
  esac
done

if [[ "$COMPOSE_FILE" == -* || ! "$COMPOSE_FILE" =~ ^[A-Za-z0-9._/-]+$ || "$COMPOSE_FILE" == /* || "$COMPOSE_FILE" == *".."* || "$COMPOSE_FILE" == *"//"* ]]; then
  echo "❌ Invalid compose file path: $COMPOSE_FILE" >&2
  exit 2
fi
if [[ ! "$PROJECT_NAME" =~ ^[A-Za-z0-9][A-Za-z0-9_.-]*$ ]]; then
  echo "❌ Invalid compose project name: $PROJECT_NAME" >&2
  exit 2
fi
if [[ ! "$RETRIES" =~ ^[0-9]+$ || ! "$RETRY_DELAY" =~ ^[0-9]+$ ]]; then
  echo "❌ retries and retry-delay must be integers" >&2
  exit 2
fi

probe_url() {
  local name="$1"
  local url="$2"
  local retries="$3"
  local delay="$4"

  local i
  for ((i=1; i<=retries; i++)); do
    if curl -fsS --max-time 6 "$url" >/dev/null 2>&1; then
      echo "✅ ${name} healthy: ${url}"
      return 0
    fi
    sleep "$delay"
  done

  echo "❌ ${name} failed health probe after ${retries} attempts: ${url}" >&2
  return 1
}

echo "🔎 Running compose health checks (project=${PROJECT_NAME}, compose=${COMPOSE_FILE})"

if ! command -v docker >/dev/null 2>&1; then
  echo "❌ docker is required" >&2
  exit 1
fi
if ! command -v curl >/dev/null 2>&1; then
  echo "❌ curl is required" >&2
  exit 1
fi

if docker compose version >/dev/null 2>&1; then
  COMPOSE_CMD=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE_CMD=(docker-compose)
else
  echo "❌ Neither 'docker compose' nor 'docker-compose' is available" >&2
  exit 1
fi

compose() {
  "${COMPOSE_CMD[@]}" -p "$PROJECT_NAME" -f "$COMPOSE_FILE" "$@"
}

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "❌ Compose file not found: $COMPOSE_FILE" >&2
  exit 1
fi

mapfile -t services < <(compose config --services)
if [[ ${#services[@]} -eq 0 ]]; then
  echo "❌ No services found in ${COMPOSE_FILE}" >&2
  exit 1
fi

failures=0
warnings=0

for svc in "${services[@]}"; do
  last_state="unknown"
  last_health="unknown"
  healthy=0

  for ((i=1; i<=RETRIES; i++)); do
    cid="$(compose ps -q "$svc")"
    if [[ -z "$cid" ]]; then
      last_state="missing"
      last_health="missing"
      sleep "$RETRY_DELAY"
      continue
    fi

    last_state="$(docker inspect -f '{{.State.Status}}' "$cid" 2>/dev/null || echo unknown)"
    last_health="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$cid" 2>/dev/null || echo unknown)"

    if [[ "$last_state" == "running" && ( "$last_health" == "healthy" || "$last_health" == "none" ) ]]; then
      healthy=1
      break
    fi

    if [[ "$last_health" == "unhealthy" || "$last_state" == "exited" || "$last_state" == "dead" ]]; then
      break
    fi

    if (( i < RETRIES )); then
      sleep "$RETRY_DELAY"
    fi
  done

  if [[ "$healthy" -eq 1 ]]; then
    echo "✅ ${svc}: state=${last_state}, health=${last_health}"
  else
    echo "❌ ${svc}: state=${last_state}, health=${last_health}" >&2
    failures=$((failures + 1))
  fi
done

# Optional host-level endpoint checks. Set APP_PLANE_HTTP_CHECKS as comma-separated URLs.
if [[ -n "${APP_PLANE_HTTP_CHECKS:-}" ]]; then
  IFS=',' read -r -a urls <<< "$APP_PLANE_HTTP_CHECKS"
  for url in "${urls[@]}"; do
    trimmed="$(echo "$url" | xargs)"
    [[ -z "$trimmed" ]] && continue
    probe_url "app-endpoint" "$trimmed" "$RETRIES" "$RETRY_DELAY" || failures=$((failures + 1))
  done
fi

if [[ -n "$OPERATOR_HEALTH_URL" ]]; then
  if probe_url "operator-plane-gateway" "$OPERATOR_HEALTH_URL" "$RETRIES" "$RETRY_DELAY"; then
    :
  else
    echo "⚠️ Operator plane endpoint unreachable: ${OPERATOR_HEALTH_URL}"
    warnings=$((warnings + 1))
  fi
fi

echo ""
echo "📊 docker compose ps"
compose ps

echo ""
if [[ "$failures" -gt 0 ]]; then
  echo "❌ Health checks failed (critical=${failures}, warnings=${warnings})" >&2
  exit 1
fi

if [[ "$warnings" -gt 0 ]]; then
  echo "⚠️ Health checks passed with warnings (critical=0, warnings=${warnings})"
  exit 2
fi

echo "✅ Health checks passed (critical=0, warnings=0)"
exit 0

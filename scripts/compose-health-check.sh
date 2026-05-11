#!/usr/bin/env bash
set -Eeuo pipefail

PROJECT_NAME="d0xeddev-app-plane"
COMPOSE_FILE="docker-compose.yml"
OPERATOR_HEALTH_URL=""
RETRIES=20
RETRY_DELAY=3
LOG_TAIL_LINES=80
COMPOSE_FAILURE_DIAGNOSTICS="${COMPOSE_FAILURE_DIAGNOSTICS:-false}"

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
    --log-tail-lines)
      LOG_TAIL_LINES="${2:-200}"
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
if [[ ! "$RETRIES" =~ ^[0-9]+$ || ! "$RETRY_DELAY" =~ ^[0-9]+$ || ! "$LOG_TAIL_LINES" =~ ^[0-9]+$ ]]; then
  echo "❌ retries, retry-delay, and log-tail-lines must be integers" >&2
  exit 2
fi
if [[ ! "$COMPOSE_FAILURE_DIAGNOSTICS" =~ ^(true|false)$ ]]; then
  echo "❌ COMPOSE_FAILURE_DIAGNOSTICS must be true or false" >&2
  exit 2
fi

# Enhanced diagnostics helper
collect_diagnostics() {
  echo "\n=== SYSTEM DIAGNOSTICS ==="
  echo "Date: $(date -u +'%Y-%m-%dT%H:%M:%SZ')"
  echo "Uptime: $(uptime 2>/dev/null || true)"
  echo "Docker version: $(docker --version 2>/dev/null || true)"
  echo "Docker compose version: $(docker compose version 2>/dev/null || docker-compose --version 2>/dev/null || true)"
  echo "\n--- docker compose ps (project=${PROJECT_NAME})"
  if compose ps >/dev/null 2>&1; then
    compose ps || true
  else
    docker ps --filter "label=com.docker.compose.project=${PROJECT_NAME}" --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}' || true
  fi
  echo "=== END DIAGNOSTICS ===\n"
}

# preserve behavior: compose wrapper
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
  collect_diagnostics
  exit 1
fi

mapfile -t services < <(compose config --services 2>/dev/null || true)
if [[ ${#services[@]} -eq 0 ]]; then
  echo "❌ No services found in ${COMPOSE_FILE}" >&2
  collect_diagnostics
  exit 1
fi

failures=0
warnings=0
failed_services=()

# function to dump logs robustly
dump_service_logs() {
  local svc="$1"

  echo ""
  echo "🧵 Recent logs for failed service: ${svc} (last ${LOG_TAIL_LINES} lines)"
  # try compose logs first
  if compose logs --tail "$LOG_TAIL_LINES" "$svc"; then
    return 0
  fi

  # fallback: find container ids and docker logs
  mapfile -t cids < <(docker ps -a \
    --filter "label=com.docker.compose.project=${PROJECT_NAME}" \
    --filter "label=com.docker.compose.service=${svc}" \
    -q)

  if [[ ${#cids[@]} -gt 0 ]]; then
    for cid in "${cids[@]}"; do
      echo "---- docker logs for container ${cid} ----"
      docker logs --tail "$LOG_TAIL_LINES" "$cid" || true
    done
  else
    echo "⚠️ Unable to find container id(s) for service ${svc}. Showing docker ps -a and recent images:" >&2
    collect_diagnostics
  fi
}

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
  collect_diagnostics
  exit 1
fi
if ! command -v curl >/dev/null 2>&1; then
  echo "❌ curl is required" >&2
  collect_diagnostics
  exit 1
fi

# run checks
for svc in "${services[@]}"; do
  last_state="unknown"
  last_health="unknown"
  healthy=0

  for ((i=1; i<=RETRIES; i++)); do
    cid="$(compose ps -q "$svc" 2>/dev/null || true)"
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
    failed_services+=("$svc")
    failures=$((failures + 1))
  fi
done

if [[ "$failures" -gt 0 && ${#failed_services[@]} -gt 0 ]]; then
  if [[ "$COMPOSE_FAILURE_DIAGNOSTICS" == "true" ]]; then
    echo ""
    echo "🧵 Recent logs for failed services"
    for svc in "${failed_services[@]}"; do
      dump_service_logs "$svc"
    done
    # extra diagnostics
    collect_diagnostics
  else
    echo "ℹ️ Failure diagnostics suppressed by default. Set COMPOSE_FAILURE_DIAGNOSTICS=true to emit project-scoped service logs and diagnostics." >&2
  fi
fi

# optional host-level endpoint checks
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

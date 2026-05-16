#!/usr/bin/env bash
set -Eeuo pipefail

REPO_PATH="${REPO_PATH:-${1:-$PWD}}"
BRANCH="${DEPLOY_BRANCH:-${2:-main}}"
REMOTE="${DEPLOY_REMOTE:-${3:-origin}}"
EXPECTED_SHA="${EXPECTED_SHA:-${4:-${GIT_COMMIT_SHA:-}}}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml}"
COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-d0xeddev-app-plane}"
SKIP_CANONICAL_SYNC="${SKIP_CANONICAL_SYNC:-false}"

if [[ "$COMPOSE_FILE" == -* || ! "$COMPOSE_FILE" =~ ^[A-Za-z0-9._/-]+$ || "$COMPOSE_FILE" == /* || "$COMPOSE_FILE" == *".."* || "$COMPOSE_FILE" == *"//"* ]]; then
  echo "❌ Invalid compose file path: $COMPOSE_FILE" >&2
  exit 2
fi
if [[ ! "$COMPOSE_PROJECT_NAME" =~ ^[A-Za-z0-9][A-Za-z0-9_.-]*$ ]]; then
  echo "❌ Invalid compose project name: $COMPOSE_PROJECT_NAME" >&2
  exit 2
fi

if [[ ! -d "$REPO_PATH/.git" ]]; then
  echo "❌ Not a git repo: $REPO_PATH" >&2
  exit 1
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "❌ docker is required" >&2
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
  "${COMPOSE_CMD[@]}" -p "$COMPOSE_PROJECT_NAME" -f "$COMPOSE_FILE" "$@"
}

cd "$REPO_PATH"

echo "== Phase 1: Canonical repo sync =="
if [[ "$SKIP_CANONICAL_SYNC" == "true" ]]; then
  echo "⚠️ Skipping canonical repo sync (SKIP_CANONICAL_SYNC=true)"
else
  bash scripts/bootstrap-deploy.sh "$REPO_PATH" "$BRANCH" "$REMOTE" "$EXPECTED_SHA"
fi

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "❌ Compose file not found after sync: $COMPOSE_FILE" >&2
  exit 1
fi

echo ""
echo "== Phase 2: Social deploy doctor =="
SOCIAL_DOCTOR_ENFORCE="${SOCIAL_DOCTOR_ENFORCE:-false}"
set +e
DOCTOR_OUTPUT="$(npx tsx scripts/social-deploy-doctor.ts --strict 2>&1)"
DOCTOR_EXIT=$?
set -e
printf '%s\n' "$DOCTOR_OUTPUT"
if [[ "$DOCTOR_EXIT" -ne 0 ]]; then
  if [[ "$SOCIAL_DOCTOR_ENFORCE" == "true" ]]; then
    echo "❌ Social deploy doctor failed with SOCIAL_DOCTOR_ENFORCE=true"
    exit "$DOCTOR_EXIT"
  fi
  echo "⚠️ Social deploy doctor reported blockers, continuing because SOCIAL_DOCTOR_ENFORCE=false"
fi

echo ""
echo "== Phase 3: Compose image availability =="
if [[ -n "${APP_IMAGE:-}" ]]; then
  if docker image inspect "$APP_IMAGE" >/dev/null 2>&1; then
    echo "✅ Compose app image present locally: $APP_IMAGE"
    echo "⚠️ Skipping compose pull because APP_IMAGE is preloaded in the local Docker cache"
  else
    echo "❌ APP_IMAGE is set but not present locally: $APP_IMAGE" >&2
    exit 1
  fi
else
  compose pull
fi

echo ""
echo "== Phase 4: Compose up -d =="
if [[ -n "${APP_IMAGE:-}" ]]; then
  compose up -d --no-build --pull never
else
  compose up -d
fi

echo ""
echo "== Phase 5: Container + endpoint health checks =="
set +e
bash scripts/compose-health-check.sh \
  --project-name "$COMPOSE_PROJECT_NAME" \
  --compose-file "$COMPOSE_FILE" \
  --operator-health-url "${OPERATOR_PLANE_HEALTH_URL:-}"
HEALTH_EXIT=$?
set -e

if [[ "$HEALTH_EXIT" -eq 1 ]]; then
  exit 1
elif [[ "$HEALTH_EXIT" -eq 2 ]]; then
  echo "⚠️ Health check reported warning(s); continuing deploy"
fi

echo ""
echo "✅ Deploy completed: ${COMPOSE_PROJECT_NAME}"
compose ps

#!/usr/bin/env bash
set -Eeuo pipefail

REPO_PATH="${REPO_PATH:-${1:-$PWD}}"
BRANCH="${DEPLOY_BRANCH:-${2:-main}}"
REMOTE="${DEPLOY_REMOTE:-${3:-origin}}"
EXPECTED_SHA="${EXPECTED_SHA:-${4:-${GIT_COMMIT_SHA:-}}}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml}"
COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-d0xeddev-app-plane}"
COMPOSE_RUNTIME_ENV_FILE="${COMPOSE_RUNTIME_ENV_FILE:-.compose.runtime.env}"
SKIP_CANONICAL_SYNC="${SKIP_CANONICAL_SYNC:-false}"

if [[ "$COMPOSE_FILE" == -* || ! "$COMPOSE_FILE" =~ ^[A-Za-z0-9._/-]+$ || "$COMPOSE_FILE" == /* || "$COMPOSE_FILE" == *".."* || "$COMPOSE_FILE" == *"//"* ]]; then
  echo "❌ Invalid compose file path: $COMPOSE_FILE" >&2
  exit 2
fi
if [[ ! "$COMPOSE_PROJECT_NAME" =~ ^[A-Za-z0-9][A-Za-z0-9_.-]*$ ]]; then
  echo "❌ Invalid compose project name: $COMPOSE_PROJECT_NAME" >&2
  exit 2
fi
if [[ "$COMPOSE_RUNTIME_ENV_FILE" == -* || ! "$COMPOSE_RUNTIME_ENV_FILE" =~ ^[A-Za-z0-9._/-]+$ || "$COMPOSE_RUNTIME_ENV_FILE" == /* || "$COMPOSE_RUNTIME_ENV_FILE" == *".."* || "$COMPOSE_RUNTIME_ENV_FILE" == *"//"* ]]; then
  echo "❌ Invalid compose runtime env file path: $COMPOSE_RUNTIME_ENV_FILE" >&2
  exit 2
fi
export COMPOSE_RUNTIME_ENV_FILE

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

prepare_runtime_env_file() {
  local target="$1"
  local sources=(".env" ".env.github-actions-runtime" "devio-x402-server/.env")
  local found=0
  local source

  local merged
  merged="$(mktemp)"
  : > "$target"
  chmod 600 "$target" 2>/dev/null || true

  for source in "${sources[@]}"; do
    if [[ -f "$source" ]]; then
      found=1
      grep -E '^[[:space:]]*[A-Za-z_][A-Za-z0-9_]*[[:space:]]*=[[:space:]]*[^[:space:]#]+' "$source" >> "$merged" || true
    fi
  done

  # Docker Compose env files should be unambiguous. Merge sources with last-value-wins
  # semantics so stale/placeholder values in preserved host .env files cannot beat the
  # freshly generated .env.github-actions-runtime values.
  awk '
    /^[[:space:]]*[A-Za-z_][A-Za-z0-9_]*[[:space:]]*=/ {
      line=$0
      sub(/^[[:space:]]*/, "", line)
      key=line
      sub(/[[:space:]]*=.*/, "", key)
      value=line
      sub(/^[^=]*=/, "", value)
      sub(/^[[:space:]]*/, "", value)
      if (value == "" || value ~ /^#/) next
      entries[key]=key "=" value
      if (!(key in seen)) {
        order[++n]=key
        seen[key]=1
      }
    }
    END {
      for (i = 1; i <= n; i++) {
        key=order[i]
        if (key in entries) print entries[key]
      }
    }
  ' "$merged" > "$target"
  rm -f "$merged"

  fallback_key_for_required_env() {
    local canonical_key="$1"
    shift

    if grep -Eq "^[[:space:]]*${canonical_key}[[:space:]]*=" "$target"; then
      return 0
    fi

    local fallback_key
    for fallback_key in "$@"; do
      local line
      line="$(grep -E "^[[:space:]]*${fallback_key}[[:space:]]*=" "$target" | tail -n1 || true)"
      if [[ -n "$line" ]]; then
        printf '\n# fallback: %s=%s\n' "$canonical_key" "$fallback_key" >> "$target"
        printf '%s=%s\n' "$canonical_key" "${line#*=}" >> "$target"
        return 0
      fi
    done
  }

  fallback_key_for_required_env X402_PAYMENT_ADDRESS NEXT_PUBLIC_X402_PAYMENT_ADDRESS PAYMENT_ADDRESS FOUNDER_WALLET TRUST_ANCHOR_WALLET
  fallback_key_for_required_env ADMIN_WALLET ADMIN_WALLET_ADDRESS TRUSTED_ADMIN_WALLET SECURITY_ADMIN_WALLET FOUNDER_WALLET TRUST_ANCHOR_WALLET
  fallback_key_for_required_env BASE_RPC_URL NEXT_PUBLIC_ALCHEMY_RPC_URL ALCHEMY_RPC_URL

  if [[ "$found" -ne 1 ]]; then
    echo "❌ No runtime env files found for compose deploy (.env, .env.github-actions-runtime, or devio-x402-server/.env)" >&2
    exit 1
  fi

  local missing=()
  local key
  for key in X402_PAYMENT_ADDRESS ADMIN_WALLET BASE_RPC_URL; do
    if ! grep -Eq "^[[:space:]]*${key}[[:space:]]*=[[:space:]]*[^[:space:]#]+" "$target"; then
      missing+=("$key")
    fi
  done

  if ! grep -Eq '^[[:space:]]*DATABASE_URL[[:space:]]*=[[:space:]]*[^[:space:]#]+' "$target"; then
    echo "⚠️ Compose runtime env has no DATABASE_URL; DB-backed routes will be limited until it is configured." >&2
  fi

  if ! grep -Eq '^[[:space:]]*(OPENAI_API_KEY|XAI_API_KEY|OPENROUTER_API_KEY|ANTHROPIC_API_KEY|GROQ_API_KEY|GEMINI_API_KEY|OLLAMA_BASE_URL)[[:space:]]*=[[:space:]]*[^[:space:]#]+' "$target"; then
    echo "⚠️ Compose runtime env has no LLM provider key/base URL; LLM-backed features may be limited." >&2
  fi

  if ! grep -Eq '^[[:space:]]*(JWT_SECRET|SESSION_SECRET)[[:space:]]*=[[:space:]]*[^[:space:]#]+' "$target"; then
    missing+=("JWT_SECRET or SESSION_SECRET")
  fi

  if [[ ${#missing[@]} -gt 0 ]]; then
    echo "❌ Compose runtime env is missing required key(s): ${missing[*]}" >&2
    echo "Set them in .env or devio-x402-server/.env on the VPS deploy path." >&2
    exit 1
  fi

  echo "✅ Compose runtime env prepared: $target (sources: .env, .env.github-actions-runtime, devio-x402-server/.env when present)"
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
echo "== Runtime env preflight =="
prepare_runtime_env_file "$COMPOSE_RUNTIME_ENV_FILE"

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

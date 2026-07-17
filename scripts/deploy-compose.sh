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
  # Merge preserved host config first and the freshly generated Actions env last,
  # so last-value-wins semantics cannot resurrect a stale DATABASE_URL.
  local sources=(".env" "devio-x402-server/.env" ".env.github-actions-runtime" ".compose.runtime.env")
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

  is_valid_eth_address() {
    [[ "${1:-}" =~ ^0x[0-9a-fA-F]{40}$ ]]
  }

  is_valid_http_url() {
    [[ "${1:-}" =~ ^https?://.+ ]]
  }

  is_valid_postgres_url() {
    [[ "${1:-}" =~ ^postgres(ql)?://[^[:space:]]+$ ]]
  }

  get_env_value() {
    local lookup_key="$1"
    local line
    line="$(grep -E "^[[:space:]]*${lookup_key}[[:space:]]*=" "$target" | tail -n1 || true)"
    if [[ -n "$line" ]]; then
      printf '%s\n' "${line#*=}"
    fi
  }

  set_env_value() {
    local set_key="$1"
    local set_value="$2"
    local escaped_value
    escaped_value="${set_value//&/\\&}"

    if grep -Eq "^[[:space:]]*${set_key}[[:space:]]*=" "$target"; then
      sed -i -E "s|^[[:space:]]*${set_key}[[:space:]]*=.*|${set_key}=${escaped_value}|" "$target"
    else
      printf '%s=%s\n' "$set_key" "$set_value" >> "$target"
    fi
  }

  clear_env_key() {
    local clear_key="$1"
    sed -i -E "/^[[:space:]]*${clear_key}[[:space:]]*=/d" "$target"
  }

  sanitize_required_env_values() {
    local x402_value admin_value base_rpc_value alchemy_value
    x402_value="$(get_env_value X402_PAYMENT_ADDRESS)"
    admin_value="$(get_env_value ADMIN_WALLET)"
    base_rpc_value="$(get_env_value BASE_RPC_URL)"

    if [[ -n "$x402_value" ]] && ! is_valid_eth_address "$x402_value"; then
      echo "⚠️ Ignoring invalid X402_PAYMENT_ADDRESS in merged compose env; fallback will be applied if available." >&2
      clear_env_key X402_PAYMENT_ADDRESS
    fi
    if [[ -n "$admin_value" ]] && ! is_valid_eth_address "$admin_value"; then
      echo "⚠️ Ignoring invalid ADMIN_WALLET in merged compose env; fallback will be applied if available." >&2
      clear_env_key ADMIN_WALLET
    fi
    if [[ -n "$base_rpc_value" ]] && ! is_valid_http_url "$base_rpc_value"; then
      echo "⚠️ Ignoring invalid BASE_RPC_URL in merged compose env; fallback will be applied if available." >&2
      clear_env_key BASE_RPC_URL
    fi

    if [[ -z "$(get_env_value X402_PAYMENT_ADDRESS)" ]]; then
      local fallback_wallet
      for fallback_wallet in ADMIN_WALLET ADMIN_WALLET_ADDRESS TRUSTED_ADMIN_WALLET SECURITY_ADMIN_WALLET FOUNDER_WALLET TRUST_ANCHOR_WALLET NEXT_PUBLIC_X402_PAYMENT_ADDRESS PAYMENT_ADDRESS; do
        local fallback_value
        fallback_value="$(get_env_value "$fallback_wallet")"
        if [[ -n "$fallback_value" ]] && is_valid_eth_address "$fallback_value"; then
          set_env_value X402_PAYMENT_ADDRESS "$fallback_value"
          break
        fi
      done
    fi

    if [[ -z "$(get_env_value ADMIN_WALLET)" ]]; then
      local fallback_admin
      for fallback_admin in ADMIN_WALLET_ADDRESS TRUSTED_ADMIN_WALLET SECURITY_ADMIN_WALLET FOUNDER_WALLET TRUST_ANCHOR_WALLET X402_PAYMENT_ADDRESS; do
        local fallback_value
        fallback_value="$(get_env_value "$fallback_admin")"
        if [[ -n "$fallback_value" ]] && is_valid_eth_address "$fallback_value"; then
          set_env_value ADMIN_WALLET "$fallback_value"
          break
        fi
      done
    fi

    if [[ -z "$(get_env_value BASE_RPC_URL)" ]]; then
      local fallback_rpc
      for fallback_rpc in NEXT_PUBLIC_ALCHEMY_RPC_URL ALCHEMY_RPC_URL; do
        local fallback_value
        fallback_value="$(get_env_value "$fallback_rpc")"
        if [[ -n "$fallback_value" ]] && is_valid_http_url "$fallback_value"; then
          set_env_value BASE_RPC_URL "$fallback_value"
          break
        fi
      done
    fi

    if [[ -z "$(get_env_value BASE_RPC_URL)" ]]; then
      alchemy_value="$(get_env_value ALCHEMY_API_KEY)"
      if [[ -n "$alchemy_value" && "$alchemy_value" != http://* && "$alchemy_value" != https://* ]]; then
        set_env_value BASE_RPC_URL "https://base-mainnet.g.alchemy.com/v2/${alchemy_value}"
      fi
    fi

    if [[ -z "$(get_env_value BASE_RPC_URL)" ]]; then
      set_env_value BASE_RPC_URL "https://mainnet.base.org"
    fi
  }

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

  sanitize_required_env_values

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

  local database_url
  database_url="$(get_env_value DATABASE_URL)"
  local db_valid=0
  is_valid_postgres_url "$database_url" && db_valid=1
  if [[ -z "$database_url" || "$db_valid" -eq 0 ]]; then
    # Sanitize: drop an invalid DATABASE_URL and fall back to any valid source
    # (.env, devio-x402-server/.env, .env.github-actions-runtime, .compose.runtime.env).
    # This prevents a stale/corrupted runtime value from blocking a valid deploy.
    if [[ -n "$database_url" ]]; then
      echo "⚠️ Ignoring invalid DATABASE_URL in merged compose env; falling back to a valid source if available." >&2
      clear_env_key DATABASE_URL
    fi
    local db_src db_val db_container_val
    # Last-resort: the currently running app container carries a known-good
    # DATABASE_URL that failed deploy runs can never poison (they exit before
    # touching the live container). Use it if every file source is corrupt.
    if [[ -z "$(get_env_value DATABASE_URL)" ]] && command -v docker >/dev/null 2>&1; then
      local app_cid
      app_cid="$(docker ps -q --filter "name=d0xeddev-app" | head -1)"
      if [[ -n "$app_cid" ]]; then
        db_container_val="$(docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$app_cid" 2>/dev/null | grep -E '^DATABASE_URL=' | tail -n1 | sed -E 's/^[^=]*=//')"
        if [[ -n "$db_container_val" ]] && is_valid_postgres_url "$db_container_val"; then
          set_env_value DATABASE_URL "$db_container_val"
          echo "✅ Recovered valid DATABASE_URL from running app container ($app_cid)" >&2
        fi
      fi
    fi
    for db_src in ".env" "devio-x402-server/.env" ".env.github-actions-runtime" ".compose.runtime.env"; do
      if [[ -z "$(get_env_value DATABASE_URL)" && -f "$db_src" ]]; then
        db_val="$(grep -E '^[[:space:]]*DATABASE_URL[[:space:]]*=' "$db_src" | tail -n1 | sed -E 's/^[^=]*=//')"
        if [[ -n "$db_val" ]] && is_valid_postgres_url "$db_val"; then
          set_env_value DATABASE_URL "$db_val"
          echo "✅ Recovered valid DATABASE_URL from $db_src" >&2
        fi
      fi
    done
    database_url="$(get_env_value DATABASE_URL)"
  fi
  if [[ -z "$database_url" ]]; then
    echo "❌ Compose runtime env is missing required key: DATABASE_URL" >&2
    exit 1
  fi
  if ! is_valid_postgres_url "$database_url"; then
    echo "❌ DATABASE_URL must use postgres:// or postgresql://; refusing to deploy a degraded registry." >&2
    exit 1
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
if [[ -z "${APP_IMAGE:-}" ]]; then
  IMAGE_TAG="${EXPECTED_SHA:-$(git rev-parse HEAD)}"
  APP_IMAGE="ghcr.io/basednukem/d0xeddev-app:${IMAGE_TAG}"
  echo "ℹ️ APP_IMAGE not provided; defaulting to $APP_IMAGE"
fi
export APP_IMAGE

if docker image inspect "$APP_IMAGE" >/dev/null 2>&1; then
  echo "✅ Compose app image present locally: $APP_IMAGE"
  echo "⚠️ Skipping compose pull because APP_IMAGE is preloaded in the local Docker cache"
else
  echo "📦 Compose app image not present locally, attempting pull: $APP_IMAGE"
  compose pull app
fi

echo ""
echo "== Phase 4: Compose up -d =="
compose up -d --no-build --pull never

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

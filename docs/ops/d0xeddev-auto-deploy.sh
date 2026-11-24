#!/usr/bin/env bash
# d0xeddev-auto-deploy.sh — VPS-native deploy pipeline (replaces GitHub Actions deploy-vps.yml)
# Triggered by systemd timer d0xeddev-auto-deploy.timer. No GitHub Actions, no GHCR, no tokens.
#
# Flow: fetch origin/main over SSH deploy key -> compare SHA -> preserve VPS-local runtime
# artifacts (config-patched.js CDP fix, social-engine data, compose patch) -> canonical sync
# -> docker build locally -> deploy-compose.sh -> health check.
set -Eeuo pipefail

REPO="/root/.hermes/docker-data/D0XEDDEV"
BRANCH="main"
SSH_KEY="/root/.ssh/github_deploy_v2"
REMOTE_SSH="git@github.com:D0xedDevi0/D0XEDDEV-private.git"
LOG="/var/log/d0xeddev-auto-deploy.log"
BK="/root/deploy-preserve"
IMAGE_PREFIX="ghcr.io/d0xeddevi0/d0xeddev-app"

export GIT_SSH_COMMAND="ssh -i ${SSH_KEY} -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"

mkdir -p "$BK"

cd "$REPO"

# ── 1. Fetch latest main ──────────────────────────────────────────────────────
# Bounded retry: a single transient network blip used to burn the whole 10-minute
# cycle and leave the unit `failed` (observed 2026-11-24 21:00Z — the same fetch
# succeeded seconds later by hand). Retry before declaring the run dead.
fetch_ok=0
for attempt in 1 2 3; do
  if git fetch "$REMOTE_SSH" refs/heads/main:refs/remotes/origin/main --force >>"$LOG" 2>&1; then
    fetch_ok=1
    break
  fi
  echo "[$(date -u +%FT%TZ)] WARN: git fetch attempt ${attempt}/3 failed" >>"$LOG"
  [[ $attempt -lt 3 ]] && sleep $((attempt * 15))
done
if [[ "$fetch_ok" != 1 ]]; then
  echo "[$(date -u +%FT%TZ)] ERROR: git fetch failed after 3 attempts (see fetch output above)" >>"$LOG"
  exit 1
fi
REMOTE_SHA="$(git rev-parse refs/remotes/origin/main)"
LOCAL_SHA="$(git rev-parse HEAD)"

# "Anything to do?" must NOT be "does the checkout match origin/main". Section 3 resets the
# checkout to the new tip BEFORE the guards and the build run, so any failure after that
# point (guard red, build red, health red) left LOCAL_SHA == REMOTE_SHA and every later run
# logged "up-to-date" and silently stopped advancing the deployment until somebody pushed
# again. Measured 2026-11-23: a red guard at 13:44 froze the box on 1bc4e012 while
# origin/main was d4bffb73, and the 13:55 run reported "up-to-date d4bffb73" without ever
# building it. The truth is a marker written only when a run finishes for real -- or, before
# that marker exists, the SHA of the image the running container is actually on.
DEPLOYED_MARKER="$BK/last-deployed-sha"
running_image_sha() {
  local cid img
  cid="$(docker ps -q --filter 'name=app-plane-app' 2>/dev/null | head -1)"
  [[ -n "$cid" ]] || return 1
  img="$(docker inspect --format '{{.Config.Image}}' "$cid" 2>/dev/null)" || return 1
  [[ -n "$img" ]] || return 1
  printf '%s' "${img##*:}"
}
DEPLOYED_SHA="$(cat "$DEPLOYED_MARKER" 2>/dev/null || true)"
[[ -n "$DEPLOYED_SHA" ]] || DEPLOYED_SHA="$(running_image_sha || true)"
echo "[$(date -u +%FT%TZ)] deployed=${DEPLOYED_SHA:0:8} checkout=${LOCAL_SHA:0:8} remote=${REMOTE_SHA:0:8}" >>"$LOG"
if [[ "$REMOTE_SHA" == "$DEPLOYED_SHA" ]]; then
  echo "[$(date -u +%FT%TZ)] up-to-date ${REMOTE_SHA:0:8} (deployed marker)" >>"$LOG"
  exit 0
fi

echo "[$(date -u +%FT%TZ)] deploying ${LOCAL_SHA:0:8} -> ${REMOTE_SHA:0:8}" >>"$LOG"

# -- 1b. Classify the change: docs/metadata-only changes still SYNC the checkout
# ------ but skip the expensive image rebuild + dashboard rebuild. Conservative:
# ------ the fast path triggers only when EVERY changed path matches the safe list.
CHANGED_PATHS="$(git diff --name-only "$LOCAL_SHA" "$REMOTE_SHA" 2>/dev/null || true)"
SKIP_IMAGE_BUILD=0
if [[ -n "$CHANGED_PATHS" ]]; then
  UNSAFE_PATHS="$(printf '%s\n' "$CHANGED_PATHS" | grep -vE '^(docs/|\.github/|skills/social-engine/data/)|\.md$' || true)"
  if [[ -z "$UNSAFE_PATHS" ]]; then
    SKIP_IMAGE_BUILD=1
    echo "[$(date -u +%FT%TZ)] change is docs/metadata only ($(printf '%s\n' "$CHANGED_PATHS" | wc -l) path(s)) - image + dashboard rebuild will be SKIPPED" >>"$LOG"
  fi
fi

# ── 2. Preserve VPS-local runtime artifacts (destroyed by reset/clean) ────────
cp -f config-patched.js "$BK/config-patched.js" 2>/dev/null || true
cp -f .env "$BK/.env" 2>/dev/null || true
cp -f .compose.runtime.env "$BK/.compose.runtime.env" 2>/dev/null || true
# NOTE: copy the CONTENTS ("src/.") into the preserve dir. `cp -rf src "$dst"` with dst
# already present copies src INTO dst, nesting a new data/ level on every run.
mkdir -p "$BK/social-data"
cp -rf skills/social-engine/data/. "$BK/social-data/" 2>/dev/null || true
if [[ -f docker-compose.yml ]]; then
  cp -f docker-compose.yml "$BK/docker-compose.yml" 2>/dev/null || true
fi

# ── 3. Canonical sync: reset tracked files, clean untracked (safe for node_modules) ─
git reset --hard "$REMOTE_SHA" >>"$LOG" 2>&1
# -fd cleans untracked files only (NOT ignored files like node_modules, .env)
# -e excludes protect VPS-local config that is not .gitignored
git clean -fd -e .env -e '.env.*' -e secrets -e config-patched.js -e '*.bak*' -e '.cdp_*' -e '.draft-*' -e '.compose.runtime.env' >>"$LOG" 2>&1 || true

# ── 4. Restore runtime artifacts ──────────────────────────────────────────────
[[ -f "$BK/config-patched.js" ]] && cp -f "$BK/config-patched.js" . 2>/dev/null || true
[[ -f "$BK/.env" ]] && cp -f "$BK/.env" . 2>/dev/null || true
[[ -f "$BK/.compose.runtime.env" ]] && cp -f "$BK/.compose.runtime.env" . 2>/dev/null || true
if [[ -d "$BK/social-data" ]]; then
  mkdir -p skills/social-engine/data
  # posted-tweets.json is the duplicate-post ledger: the preserved VPS runtime snapshot and
  # the git-canonical copy must never clobber each other -> keep the union (by entry key).
  CANON="skills/social-engine/data/posted-tweets.json"
  SNAP="$BK/social-data/posted-tweets.json"
  CANON_PRE="$(mktemp)"; UNION_TMP="$(mktemp)"
  if [[ -f "$CANON" ]]; then cp -f "$CANON" "$CANON_PRE"; else : >"$CANON_PRE"; fi
  cp -rf "$BK/social-data"/. skills/social-engine/data/ 2>/dev/null || true
  if [[ -s "$CANON_PRE" ]] && jq -e "type==\"array\"" "$CANON_PRE" >/dev/null 2>&1 \
     && [[ -f "$SNAP" ]] && jq -e "type==\"array\"" "$SNAP" >/dev/null 2>&1 \
     && jq -s "def k: (.id // .platformPostIds.twitter // .twitterId // ((.text // \"\") + \"|\" + (.postedAt // \"\"))); reduce (.[0] + .[1])[] as \$e ([]; if any(.[]; k == (\$e|k)) then . else . + [\$e] end)" "$CANON_PRE" "$SNAP" >"$UNION_TMP" 2>/dev/null \
     && [[ "$(jq length "$UNION_TMP" 2>/dev/null || echo 0)" -ge "$(jq length "$CANON_PRE" 2>/dev/null || echo 0)" ]] \
     && [[ "$(jq length "$UNION_TMP" 2>/dev/null || echo 0)" -ge "$(jq length "$SNAP" 2>/dev/null || echo 0)" ]]; then
    mv -f "$UNION_TMP" "$CANON"; cp -f "$CANON" "$SNAP"
  elif [[ -s "$CANON_PRE" ]]; then
    cp -f "$CANON_PRE" "$CANON"
  fi
  echo "[$(date -u +%FT%TZ)] social ledger: $(jq length "$CANON" 2>/dev/null) entries (canonical+snapshot union)" >>"$LOG"
  rm -f "$CANON_PRE" "$UNION_TMP"
fi

# ── 4b. Recursive-copy self-heal ─────────────────────────────────────────────
# Guards the preserve/restore cycle: a nested data/data/... tree deepens one level per
# run, costs ~64s per copy and ~400MB of allocated blocks. Never let one survive a deploy.
for NEST in skills/social-engine/data "$BK/social-data"; do
  if [[ -d "$NEST/data" ]]; then
    echo "[$(date -u +%FT%TZ)] WARNING: nested data/ artifact in $NEST - removing (preserve-copy bug guard)" >>"$LOG"
    rm -rf "$NEST/data"
  fi
done

# Env preflight: refuse to deploy if the merged config lacks required keys.
# (Prevents the silent-config-loss failure mode seen 2026-08-11.)
preflight_missing=()
for key in X402_PAYMENT_ADDRESS ADMIN_WALLET BASE_RPC_URL DATABASE_URL; do
  grep -qE "^${key}=[^[:space:]#]+" .env 2>/dev/null || preflight_missing+=("$key")
done
grep -qE "^(JWT_SECRET|SESSION_SECRET)=[^[:space:]#]+" .env 2>/dev/null || preflight_missing+=("JWT_SECRET or SESSION_SECRET")
if [[ ${#preflight_missing[@]} -gt 0 ]]; then
  echo "[$(date -u +%FT%TZ)] ERROR: .env missing required keys: ${preflight_missing[*]}" >>"$LOG"
  exit 1
fi
echo "[$(date -u +%FT%TZ)] env preflight OK (4 core keys present)" >>"$LOG"

# Re-apply the config-patched.js volume mount if the canonical compose lacks it
# (idempotent; only inserts when the mount is absent).
if [[ -f config-patched.js ]] && ! grep -q "config-patched.js" docker-compose.yml 2>/dev/null; then
  awk '
    /PYTHONUNBUFFERED: "1"/ && !done {
      print; print "    volumes:"; print "      - ./config-patched.js:/app/devio-x402-server/config.js:ro"; done=1; next
    }
    { print }
  ' docker-compose.yml > docker-compose.yml.new && mv docker-compose.yml.new docker-compose.yml
  echo "[$(date -u +%FT%TZ)] re-applied config-patched.js volume mount" >>"$LOG"
fi

# -- 4b. Docs-only fast path: the checkout is already synced (sections 2-4), so
# ------ stop here rather than paying ~10-15 min for a byte-identical image.
if [[ "$SKIP_IMAGE_BUILD" == "1" ]]; then
  echo "[$(date -u +%FT%TZ)] sync-only deploy ${LOCAL_SHA:0:8} -> ${REMOTE_SHA:0:8}" >>"$LOG"
  echo "[$(date -u +%FT%TZ)] DEPLOY OK (sync only, no rebuild) ${REMOTE_SHA:0:8}" >>"$LOG"
  # The fast path still "handled" this SHA, so record it -- otherwise the next run would
  # see remote != deployed and pay for a full image rebuild of an unchanged tree.
  printf '%s\n' "$REMOTE_SHA" >"$DEPLOYED_MARKER.tmp" && mv -f "$DEPLOYED_MARKER.tmp" "$DEPLOYED_MARKER"
  exit 0
fi

# -- 4c. Deploy-regression guards (fail closed). Runs on the freshly synced checkout
# ------ (reset/clean/restore are done) and only when a real build is about to happen.
# ------ scripts/test-deploy-*.ts assert this pipeline's own invariants (compose env
# ------ merge, workflow wiring, Dockerfile). Nothing else runs them and they had
# ------ silently gone RED on main, so a red guard means the deploy path is unguarded:
# ------ refuse to deploy rather than ship blind. Skipped with a WARNING only when the
# ------ checkout cannot run tsx, so the gate can never brick a fresh clone.
if [[ -x node_modules/.bin/tsx ]]; then
  GUARD_RC=0
  if command -v npm >/dev/null 2>&1 && grep -q '"test:deploy-guards"' package.json; then
    GUARD_OUT="$(npm run test:deploy-guards --silent 2>&1)" || GUARD_RC=$?
  else
    GUARD_OUT="$(node_modules/.bin/tsx scripts/test-deploy-regressions.ts 2>&1 && node_modules/.bin/tsx scripts/test-compose-env-overlay.ts 2>&1)" || GUARD_RC=$?
  fi
  if [[ "$GUARD_RC" -ne 0 ]]; then
    echo "[$(date -u +%FT%TZ)] ❌ deploy-regression guards FAILED (rc=$GUARD_RC) - deploy aborted, containers untouched" >>"$LOG"
    printf '%s\n' "$GUARD_OUT" | tail -25 >>"$LOG"
    exit 1
  fi
  echo "[$(date -u +%FT%TZ)] deploy-regression guards passed" >>"$LOG"
else
  echo "[$(date -u +%FT%TZ)] WARN: node_modules/.bin/tsx missing - deploy-regression guards SKIPPED" >>"$LOG"
fi

# ── 5. Build the app image locally (no GHCR dependency) ──────────────────────
IMAGE="${IMAGE_PREFIX}:${REMOTE_SHA}"
echo "[$(date -u +%FT%TZ)] docker build ${IMAGE} (this takes several minutes)" >>"$LOG"
if ! docker build -t "$IMAGE" . >>"$LOG" 2>&1; then
  echo "[$(date -u +%FT%TZ)] ERROR: docker build failed" >>"$LOG"
  exit 1
fi

# ── 5b. Report the config-patched.js mount state (declaration vs file) ──────
{
  if grep -q "config-patched.js" docker-compose.yml 2>/dev/null; then
    DECL="declared in repo compose"
  else
    DECL="NOT declared (runtime injection must handle it)"
  fi
  if [ -f config-patched.js ]; then
    FILE="present ($(stat -c '%s bytes mode %a uid %u' config-patched.js))"
  else
    FILE="MISSING - compose will mount an empty path"
  fi
  echo "[$(date -u +%FT%TZ)] config-patched.js mount: $DECL; file: $FILE"
} >>"$LOG" 2>&1 || true
# ── 6. Deploy via the battle-tested compose deployer ─────────────────────────
echo "[$(date -u +%FT%TZ)] deploy-compose.sh start" >>"$LOG"
if ! APP_IMAGE="$IMAGE" \
     COMPOSE_PROJECT_NAME="d0xeddev-app-plane" \
     GIT_COMMIT_SHA="$REMOTE_SHA" \
     SKIP_CANONICAL_SYNC="true" \
     bash scripts/deploy-compose.sh "$REPO" "$BRANCH" origin "$REMOTE_SHA" >>"$LOG" 2>&1; then
  echo "[$(date -u +%FT%TZ)] ERROR: deploy-compose.sh failed" >>"$LOG"
  exit 1
fi

# ── 6b. Assert the container that is RUNNING is the image just built. "The compose command
# ------ exited 0" is not the same claim: if the image reference never reached the compose
# ------ env, compose happily recreates the old image and the health check still passes.
RUNNING_IMAGE="$(docker inspect --format '{{.Config.Image}}' "$(docker ps -q --filter 'name=app-plane-app' 2>/dev/null | head -1)" 2>/dev/null || true)"
if [[ "$RUNNING_IMAGE" != "$IMAGE" ]]; then
  echo "[$(date -u +%FT%TZ)] ERROR: running container is '${RUNNING_IMAGE:-<none>}' but expected '$IMAGE' - NOT marking deployed" >>"$LOG"
  exit 1
fi
echo "[$(date -u +%FT%TZ)] running container confirmed on ${IMAGE##*:}" >>"$LOG"

# ── 7. Rebuild + restart the Next.js dashboard (:3000 — admin.d0xeddev.com,
# ────── api /paraswarm-ui). The docker app-plane is separate; the systemd
# ────── d0xeddev-dashboard.service runs `next start` from this SAME repo dir
# ────── but is NOT rebuilt by deploy-compose.sh. Rebuild .next and restart it
# ────── so the web dashboard tracks main too. NON-FATAL: a dashboard build
# ────── failure is logged and must not roll back the docker deploy.
echo "[$(date -u +%FT%TZ)] dashboard: next build start" >>"$LOG"
if (
  set -a
  # shellcheck disable=SC1091
  . "$REPO/.env" 2>/dev/null || true
  set +a
  export NODE_ENV=production
  cd "$REPO"
  npm run build
) >>"$LOG" 2>&1; then
  systemctl restart d0xeddev-dashboard
  echo "[$(date -u +%FT%TZ)] dashboard: next build + restart OK" >>"$LOG"
else
  echo "[$(date -u +%FT%TZ)] WARN: dashboard next build failed — docker deploy unaffected (manual rebuild needed)" >>"$LOG"
fi

# ── 8. Mark this SHA deployed. Only here, only after the build, the compose deploy, the
# ------ health check (inside deploy-compose.sh) and the running-image assertion above.
printf '%s\n' "$REMOTE_SHA" >"$DEPLOYED_MARKER.tmp" && mv -f "$DEPLOYED_MARKER.tmp" "$DEPLOYED_MARKER"
echo "[$(date -u +%FT%TZ)] DEPLOY OK ${REMOTE_SHA:0:8} (deployed marker -> ${REMOTE_SHA:0:8})" >>"$LOG"

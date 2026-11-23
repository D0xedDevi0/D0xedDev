#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# D0xedDev Agent Hub — ROLLBACK (docker-native)
# ═══════════════════════════════════════════════════════════════════════════
# The PM2-era version of this script re-installed host dependencies and reloaded
# PM2 processes via `ecosystem.config.js`. Neither exists in this architecture:
# production runs an immutable per-commit image tag, driven by the systemd timer
# d0xeddev-auto-deploy.timer. This script pins the app plane to the image built
# from a chosen commit. Legacy copy: scripts/archive/rollback.pm2-legacy.sh
# Authoritative map: docs/deployment-architecture.md
#
# Usage:
#   ./scripts/rollback.sh --list              # recent commits + locally built images
#   ./scripts/rollback.sh <sha> --dry-run     # print every command, change nothing
#   ./scripts/rollback.sh <sha> --yes         # perform the rollback
#
# WHY --yes EXISTS: the auto-deploy timer would redeploy origin/main within 10
# minutes and silently undo a pinned rollback, so this script stops the timer and
# requires explicit confirmation. To make a rollback DURABLE, revert on main:
#     git revert <bad-sha> && git push origin main     # timer then converges alone
# ═══════════════════════════════════════════════════════════════════════════
set -Eeuo pipefail

# Re-exec from a private copy: step 2 runs `git reset --hard`, which would rewrite
# this very file while bash is still reading it.
if [[ "${ROLLBACK_SELF_COPY:-0}" != "1" ]]; then
  _self="$(mktemp /tmp/d0xeddev-rollback.XXXXXX.sh)"
  cp "$0" "$_self"; chmod +x "$_self"
  ROLLBACK_SELF_COPY=1 exec bash "$_self" "$@"
fi
trap 'rm -f "$0"' EXIT

REPO_PATH="${REPO_PATH:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
IMAGE_PREFIX="${IMAGE_PREFIX:-ghcr.io/d0xeddevi0/d0xeddev-app}"
TIMER="${DEPLOY_TIMER:-d0xeddev-auto-deploy.timer}"
APP_CONTAINER="${APP_CONTAINER:-d0xeddev-app-plane-app-1}"
DRY_RUN=0; CONFIRMED=0; LIST=""; TARGET_SHA=""

usage() {
  cat <<'USAGE'
Usage:
  ./scripts/rollback.sh --list              recent commits + locally built images
  ./scripts/rollback.sh <sha> --dry-run     print every command, change nothing
  ./scripts/rollback.sh <sha> --yes         perform the rollback
USAGE
}

run() {
  if [[ "$DRY_RUN" == "1" ]]; then printf '  [dry-run] %s\n' "$*"; else printf '  $ %s\n' "$*"; "$@"; fi
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --help|-h) usage; exit 0 ;;
    --dry-run) DRY_RUN=1 ;;
    --yes|-y)  CONFIRMED=1 ;;
    --list)    LIST=1 ;;
    -*) echo "unknown flag: $1" >&2; usage >&2; exit 2 ;;
    *)  TARGET_SHA="$1" ;;
  esac
  shift
done

cd "$REPO_PATH"

if [[ -n "$LIST" ]]; then
  echo "Recent commits:"; git log --oneline -12
  echo; echo "Locally built app images:"
  docker images --format '{{.Tag}}  {{.CreatedSince}}  {{.Size}}' "$IMAGE_PREFIX" 2>/dev/null | head -12 \
    || echo "  (none)"
  exit 0
fi

if [[ -z "$TARGET_SHA" ]]; then echo "❌ no target SHA given" >&2; usage >&2; exit 2; fi
if ! git cat-file -e "${TARGET_SHA}^{commit}" 2>/dev/null; then
  echo "❌ ${TARGET_SHA} is not a commit here (try: git fetch origin)" >&2; exit 2
fi

FULL="$(git rev-parse "$TARGET_SHA")"
IMAGE="${IMAGE_PREFIX}:${FULL}"
echo "Target  : $(git rev-parse --short=12 "$TARGET_SHA")"
echo "Image   : $IMAGE"
echo "Running : $(docker inspect -f '{{.Config.Image}}' "$APP_CONTAINER" 2>/dev/null || echo 'unknown (container absent)')"
echo

if [[ "$DRY_RUN" == "0" && "$CONFIRMED" == "0" ]]; then
  echo "❌ refusing to touch production without --yes (or use --dry-run)" >&2; exit 2
fi

echo "== 1. Stop the auto-deploy timer (it would rewrite this rollback) =="
run systemctl stop "$TIMER"

echo; echo "== 2. Check out the target commit =="
run git fetch origin --quiet
run git reset --hard "$TARGET_SHA"

echo; echo "== 3. Ensure an image exists for this commit =="
if [[ "$DRY_RUN" == "0" ]] && docker image inspect "$IMAGE" >/dev/null 2>&1; then
  echo "  ✅ already built: $IMAGE"
else
  run docker build -t "$IMAGE" .
fi

echo; echo "== 4. Deploy the pinned image =="
if [[ "$DRY_RUN" == "1" ]]; then
  echo "  [dry-run] APP_IMAGE=$IMAGE EXPECTED_SHA=$FULL SKIP_CANONICAL_SYNC=true bash scripts/deploy-compose.sh"
else
  APP_IMAGE="$IMAGE" EXPECTED_SHA="$FULL" SKIP_CANONICAL_SYNC=true bash scripts/deploy-compose.sh
fi

echo; echo "== 5. Verify =="
run docker inspect -f '{{.State.Status}} {{.State.Health.Status}}' "$APP_CONTAINER"

cat <<EOF

──────────────────────────────────────────────────────────────────────────
Rollback pinned to $(git rev-parse --short=12 "$TARGET_SHA"). TIMER IS STOPPED.

  make it durable :  git revert <bad-sha> && git push origin main
                     sudo systemctl start $TIMER
  undo rollback   :  sudo systemctl start $TIMER   (main redeploys within 10 min)
──────────────────────────────────────────────────────────────────────────
EOF

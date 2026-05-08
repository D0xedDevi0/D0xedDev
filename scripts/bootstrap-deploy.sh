#!/usr/bin/env bash
set -Eeuo pipefail

REPO_PATH="${1:-$PWD}"
BRANCH="${2:-main}"
REMOTE="${3:-origin}"
EXPECTED_SHA="${4:-${GIT_COMMIT_SHA:-}}"

if [[ ! -d "$REPO_PATH/.git" ]]; then
  echo "❌ Not a git repo: $REPO_PATH" >&2
  exit 1
fi

cd "$REPO_PATH"

echo "🔄 Canonical sync: ${REMOTE}/${BRANCH} -> $(pwd)"

if ! git diff --quiet || ! git diff --cached --quiet; then
  echo "⚠️ Local modifications detected. Discarding for canonical sync."
fi

git fetch --prune "$REMOTE" "$BRANCH"
git checkout -B "$BRANCH" "${REMOTE}/${BRANCH}"
git reset --hard "${REMOTE}/${BRANCH}"

if [[ -n "$EXPECTED_SHA" ]]; then
  if ! git cat-file -e "${EXPECTED_SHA}^{commit}" 2>/dev/null; then
    echo "❌ Expected commit not found: $EXPECTED_SHA" >&2
    exit 1
  fi
  git reset --hard "$EXPECTED_SHA"
fi

# Preserve runtime deployment state while still enforcing canonical source sync.
# - .env* usually contains machine-local secrets/config
# - secrets/ usually contains Docker secret material mounted at runtime
git clean -fdx -e .env -e .env.* -e secrets/ -e secrets/*

echo "✅ Repo synced to $(git rev-parse --short HEAD) on ${BRANCH}"

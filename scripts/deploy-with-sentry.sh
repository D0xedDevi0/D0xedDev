#!/usr/bin/env bash
# deploy-with-sentry.sh — Build, upload source maps, and notify Sentry of a new release
#
# Required environment variables:
#   SENTRY_AUTH_TOKEN   — Sentry internal integration token
#   SENTRY_ORG          — Sentry organization slug
#   SENTRY_PROJECT      — Sentry project slug (frontend)
#
# Optional:
#   GIT_COMMIT_SHA      — defaults to the current HEAD commit
#
# Usage: ./scripts/deploy-with-sentry.sh

set -euo pipefail

: "${SENTRY_AUTH_TOKEN:?SENTRY_AUTH_TOKEN must be set}"
: "${SENTRY_ORG:?SENTRY_ORG must be set}"
: "${SENTRY_PROJECT:?SENTRY_PROJECT must be set}"

GIT_COMMIT_SHA="${GIT_COMMIT_SHA:-$(git rev-parse HEAD)}"
export GIT_COMMIT_SHA
export NEXT_PUBLIC_GIT_COMMIT_SHA="$GIT_COMMIT_SHA"

echo "🚀 Deploying release: $GIT_COMMIT_SHA"

# 1. Build Next.js (source maps uploaded automatically via withSentryConfig)
echo "📦 Building Next.js frontend..."
npm run build

# 2. Create a Sentry release and associate commits
echo "🔖 Creating Sentry release $GIT_COMMIT_SHA..."
npx @sentry/cli releases new "$GIT_COMMIT_SHA" \
  --org "$SENTRY_ORG" \
  --project "$SENTRY_PROJECT"

npx @sentry/cli releases set-commits "$GIT_COMMIT_SHA" \
  --org "$SENTRY_ORG" \
  --project "$SENTRY_PROJECT" \
  --auto

npx @sentry/cli releases finalize "$GIT_COMMIT_SHA" \
  --org "$SENTRY_ORG" \
  --project "$SENTRY_PROJECT"

echo "✅ Sentry release $GIT_COMMIT_SHA finalised"
echo "   View at: https://sentry.io/organizations/$SENTRY_ORG/releases/$GIT_COMMIT_SHA/"

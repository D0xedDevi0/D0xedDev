#!/usr/bin/env bash
# Pre-deploy typecheck gate for the Bankr-hosted x402 handlers.
# These files are EXCLUDED from the app tsconfig (x402/**/*), so `tsc -p` never
# checks them — a ReferenceError-class bug (ctx out of scope in json()) shipped
# to production and 500'd every paid scam-score call. Run this before any
# `bankr x402 deploy`.
set -euo pipefail
cd "$(dirname "$0")/.."
exec npx tsc --noEmit \
  --target es2022 --module esnext --moduleResolution bundler \
  --lib es2022,dom --types node --skipLibCheck \
  x402/*/index.ts

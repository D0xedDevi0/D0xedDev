#!/usr/bin/env bash
# Runs EVERY scripts/test-*.ts - including the ones no npm script wraps - so a test
# can no longer rot invisibly. The npm-wired suite (npm run test:*) is a subset of this.
#
# Usage:  bash scripts/run-all-tests.sh [glob]     e.g. 'test-visual-*'
#         TEST_TIMEOUT=600 bash scripts/run-all-tests.sh     (default 240s per test)
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1
PATTERN="${1:-test-*.ts}"
TEST_TIMEOUT="${TEST_TIMEOUT:-240}"

# Tests that cannot pass without credentials or a local service. Reported as SKIP so the
# gap stays visible instead of being silently green.
ENV_GATED=$(cat <<'GATED'
test-cdp-facilitator:needs CDP credentials (CDP_API_KEY.json or CDP_* env)
test-llm-router-config:needs a local Ollama on 127.0.0.1:11434
GATED
)

pass=0; fail=0; skip=0; failed=()
for f in scripts/$PATTERN; do
  [ -f "$f" ] || continue
  base=$(basename "$f" .ts)
  reason=$(printf '%s\n' "$ENV_GATED" | sed -n "s/^$base://p")
  if [ -n "$reason" ]; then
    printf '  SKIP %-46s (%s)\n' "$base" "$reason"; skip=$((skip+1)); continue
  fi
  if timeout "$TEST_TIMEOUT" npx tsx "$f" >/tmp/run-all-tests.out 2>&1; then
    printf '  PASS %s\n' "$base"; pass=$((pass+1))
  else
    printf '  FAIL %s\n' "$base"; fail=$((fail+1)); failed+=("$base")
    grep -m1 -E "AssertionError|Error:|error TS|ERR_MODULE" /tmp/run-all-tests.out | sed 's/^/        /'
  fi
done
printf '\n  %d pass, %d fail, %d skipped (per-test timeout %ss)\n' "$pass" "$fail" "$skip" "$TEST_TIMEOUT"
if [ "$fail" -gt 0 ]; then printf '  failing: %s\n' "${failed[*]}"; exit 1; fi

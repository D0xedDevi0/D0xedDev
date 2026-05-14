#!/usr/bin/env bash
set -Eeuo pipefail

cd /app

ML_CMD=(python3 -m ml.inference.predict)
X402_CMD=(node devio-x402-server/index.js)

echo "🚀 Starting app-plane services"
echo "  • ML inference : ${ML_CMD[*]}"
echo "  • x402 server  : ${X402_CMD[*]}"

"${ML_CMD[@]}" &
ML_PID=$!

"${X402_CMD[@]}" &
X402_PID=$!

cleanup() {
  echo "🛑 Shutdown signal received; stopping services"
  kill "$ML_PID" "$X402_PID" 2>/dev/null || true
  wait "$ML_PID" 2>/dev/null || true
  wait "$X402_PID" 2>/dev/null || true
}

trap cleanup SIGINT SIGTERM

set +e
wait -n "$ML_PID" "$X402_PID"
EXIT_CODE=$?
set -e

if ! kill -0 "$ML_PID" 2>/dev/null; then
  echo "❌ ML inference process exited"
fi
if ! kill -0 "$X402_PID" 2>/dev/null; then
  echo "❌ x402 process exited"
fi

cleanup
exit "$EXIT_CODE"

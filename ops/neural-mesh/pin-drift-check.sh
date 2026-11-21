#!/usr/bin/env bash
# NEURAL_MESH external agent-identity registry — INDEPENDENT PIN DRIFT CHECK.
#
# Verifies /var/lib/neural-mesh/identities.jsonl on dev-vps against the head
# retained on this host (the pin file), so a silent truncation/rewrite of the
# registry is detectable from OUTSIDE the registry itself.
#
# Contract (watchdog pattern):
#   - clean  -> no output, exit 0
#   - any drift / unreachable / unparseable -> print ONE report, exit 0
#   - non-zero exit is reserved for the script dying before it can speak
#     (that is what trips the engine's own error alert).
# Set PIN_DRIFT_ALWAYS=1 to print even when clean (used by the selftest).
set -uo pipefail

PIN_FILE="${NEURAL_MESH_PIN_FILE:-/opt/data/neural-mesh-identity-pin.json}"
SSH_CFG="${NEURAL_MESH_SSH_CONFIG:-/opt/data/.ssh/config}"
SSH_HOST="${NEURAL_MESH_SSH_HOST:-dev-vps}"
REPO="${NEURAL_MESH_REPO:-/opt/data/NEURAL_MESH}"
REGISTRY="${NEURAL_MESH_REGISTRY:-/var/lib/neural-mesh/identities.jsonl}"
VERIFIER="scripts/verify_identity_registry.py"

PY="$(command -v python3 || echo /usr/bin/python3)"
SSH="$(command -v ssh || echo /usr/bin/ssh)"

if [ ! -r "$PIN_FILE" ]; then
  printf '%s\n' "🟦 NEURAL_MESH identity-registry drift check" \
    "ALERT: pin file unreadable at $PIN_FILE — cannot verify, treat as drift." \
    "  (the pin must live on a host OTHER than the registry host)"
  exit 0
fi

read -r GENESIS PIN < <("$PY" - "$PIN_FILE" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
print(d.get("ledger_genesis", ""), d.get("current_head", ""))
PY
)

if [ -z "${GENESIS:-}" ] || [ -z "${PIN:-}" ]; then
  printf '%s\n' "🟦 NEURAL_MESH identity-registry drift check" \
    "ALERT: $PIN_FILE has no ledger_genesis/current_head to verify against."
  exit 0
fi

# Remote python resolves via PATH inside the remote shell on purpose: the
# registry host and this host do not share an interpreter path.
OUT="$("$SSH" -F "$SSH_CFG" -o BatchMode=yes -o ConnectTimeout=15 "$SSH_HOST" \
  "cd $REPO && python3 $VERIFIER '$REGISTRY' '$GENESIS' '$PIN'" 2>&1)"
RC=$?

"$PY" - "$RC" "$PIN" "$GENESIS" "$REGISTRY" "$OUT" "${PIN_DRIFT_ALWAYS:-}" <<'PY'
import json, sys
rc, pin, genesis, registry, raw, always = (
    int(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], sys.argv[6])
banner = "🟦 NEURAL_MESH identity-registry drift check"

def say(*lines):
    print(banner)
    for line in lines:
        print(line)

if rc != 0 and not raw.strip():
    say("ALERT: dev-vps unreachable or verifier silent (ssh rc=%d)." % rc,
        "  registry   : %s" % registry,
        "  pinned head: %s" % pin)
    raise SystemExit(0)

try:
    verdict = json.loads(raw.strip().splitlines()[-1])
except Exception:
    say("ALERT: unparseable verifier output (ssh rc=%d)." % rc,
        "  raw: %s" % raw.strip()[:400])
    raise SystemExit(0)

if verdict.get("ok") and verdict.get("head") == pin:
    if always:
        say("OK: registry head matches the independently retained pin.",
            "  registry : %s" % registry,
            "  entries  : %s" % verdict.get("entries"),
            "  head     : %s" % pin,
            "  genesis  : %s" % genesis,
            "  bindings : %s" % ", ".join(sorted((verdict.get("bindings") or {}).keys())))
    raise SystemExit(0)

say("ALERT: registry head does NOT match the independently retained pin.",
    "  registry : %s" % registry,
    "  reason   : %s" % (verdict.get("reason") or "unknown"),
    "  entries  : %s walked from genesis before the mismatch" % (
        verdict.get("entries") if verdict.get("entries") is not None else "?"),
    "  observed : %s" % verdict.get("head"),
    "  expected : %s" % pin,
    "  Action   : investigate before accepting further bindings; never re-pin",
    "             from a hash read out of the registry under suspect.")
PY

# ── phase 2: is the deployed service actually consuming the registry? ─────────
# A registry nothing reads is a document. The live report is what consumers read,
# so assert on that rather than on the unit file: it catches both "the binding
# was switched off" and "the ledger now fails for another reason".
# The port comes from the service's own .env unless NEURAL_MESH_VERIFY_PORT
# overrides it locally - the self-test uses that to exercise the failure path.
VERIFY_PORT="${NEURAL_MESH_VERIFY_PORT:-\$NEURAL_MESH_PORT}"
LIVE_OUT="$("$SSH" -F "$SSH_CFG" -o BatchMode=yes -o ConnectTimeout=15 "$SSH_HOST" \
  "set -a; . $REPO/.env 2>/dev/null; set +a; curl -sS --max-time 10 http://127.0.0.1:$VERIFY_PORT/mesh/ledger/verify" 2>&1)"
LIVE_RC=$?

"$PY" - "$LIVE_RC" "$LIVE_OUT" "${PIN_DRIFT_ALWAYS:-}" "$REGISTRY" "$REPO" <<'PY'
import json, sys
rc, raw, always, registry, repo = (
    int(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5])
banner = "🟦 NEURAL_MESH identity-registry drift check"

def say(*lines):
    print(banner)
    for line in lines:
        print(line)

if rc != 0 and not raw.strip():
    say("ALERT: could not read the live ledger verify report (ssh rc=%d)." % rc,
        "  registry : %s" % registry,
        "  So there is no evidence the deployed service enforces the binding at all.")
    raise SystemExit(0)

try:
    live = json.loads(raw.strip().splitlines()[-1])
except Exception:
    say("ALERT: live ledger verify report unparseable - enforcement unproven.",
        "  raw: %s" % raw.strip()[:300])
    raise SystemExit(0)

if not live.get("ok"):
    say("ALERT: the live ledger verify report is FAILING.",
        "  kind      : %s" % live.get("kind"),
        "  broken_at : %s" % live.get("broken_at"),
        "  reason    : %s" % (live.get("reason") or "")[:300])
    raise SystemExit(0)

src, bound = live.get("bindings_source") or "", live.get("bindings") or {}
if src and bound:
    if always:
        say("OK: the live service enforces the registry binding.",
            "  registry : %s" % src,
            "  labels   : %s" % ", ".join(sorted(bound)),
            "  pinned   : %s" % (live.get("bindings_pinned") or "(no independent head pinned)"),
            "  unbound  : %s signed entries with no binding" % live.get("unbound_signed"))
    raise SystemExit(0)

say("ALERT: the deployed service is NOT enforcing identity bindings.",
    "  registry expected: %s" % registry,
    "  bindings_source  : %r" % src,
    "  labels bound     : %s" % (", ".join(sorted(bound)) if bound else "none"),
    "  Effect: a valid signature no longer proves which label it was written under.",
    "  Action: confirm NEURAL_MESH_IDENTITY_REGISTRY and NEURAL_MESH_IDENTITY_HEAD",
    "          are in %s/.env and that neural-mesh.service was restarted." % repo)
PY
exit 0

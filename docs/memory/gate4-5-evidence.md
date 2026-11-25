# Gate 4 + Gate 5 evidence — the flip and the cold proof

Date: 2026-11-25, ~20:29–20:36 UTC. Host: the gateway container, `HERMES_HOME=/opt/data`.

## Gate 4 — cutover

Flip was run as a detached script (`~/.hermes/cache/memcutover/flip.sh`) because the
restart it needs kills the session that starts it. It:

1. copied the rehearsal store to `/opt/data/neural-mesh/mesh.db` via the SQLite backup API
   (9,588,736 bytes, 1,641 nodes);
2. saved `config.before-flip.yaml`, then set `memory.provider: neural-mesh`;
3. restarted the gateway with `hermes gateway run --replace`.

Evidence:

- `grep -A8 '^memory:' /opt/data/config.yaml | grep provider` → `provider: neural-mesh`
- `hermes memory status` → `Provider:  neural-mesh`, `Plugin: installed ✓`, `Status: available ✓`
- `/opt/data/neural-mesh/mesh.db` → present, 1,641 nodes
- `Mesh.verify_memory(deep=True)` → `VerifyReport(ok=True, checked=1641, nodes=1641, ...)`
- gateway log `/opt/data/logs/gateways/default/current`:
  `2026-11-25 20:33:36.650288627  🧠 neural-mesh — recalled 5 memories`

That log line is the live provider serving a real turn. This build does not emit the
literal `Memory provider 'neural-mesh' registered` / `activated` strings the plan
expected, so the gate checks the equivalent runtime evidence instead of a string that
does not exist here — recorded as a substitution, not a silent edit.

## Gate 5 — cold proof

- Probe run in an isolated `HOME`/`HERMES_HOME` (a fresh mktemp directory), so no session
  store, transcript, or cache is reachable to the process — stronger than clearing
  `sessions/`, and it does not destroy the operator's history.
- Output: `{"nodes": 1641, "hits": 19, "of": 20, "injections": 0}` (exit 0)
- Durability across restart: the flip itself restarted the gateway, and the first turn of
  the new process recalled five real memories from the migrated corpus (log line above),
  so recall survives a process restart rather than living in a warm cache.
- `mesh_verify` OK; node count matches the cutover number (1,641).

`bash ~/.hermes/cache/memcutover/gate.sh` → `GATE OK` (checks 1–7: config, status, store,
verify, live recall line, cold probe, backup freshness).

## Rollback

`~/.hermes/cache/memcutover/rollback.sh` restores `config.before-flip.yaml` and restarts
the gateway. The YantrikDB store was never modified (opened read-only throughout), so
rollback loses nothing. Kept until day 30.

Drilled 2026-11-25 20:38–20:39 UTC (`rollback-drill.log`):

- `[20:38:11] step 1: rollback` → `[20:38:51] status after rollback: Provider: yantrikdb`
  (40s wall clock, one command)
- `[20:39:22] status after re-flip: Provider: neural-mesh`
- `[20:39:30] gate rc=0` — full GATE OK on the way back

YantrikDB itself: last write 19:32:40 UTC, i.e. before the cutover at 20:29. It has taken
no writes since the flip, which is what "retained read-only" is supposed to look like.

## Phase 6 progress (first 72h)

- Backup: `/opt/data/neural-mesh/backup.py` → `backups/mesh-2026-11-25.db`, 1,641 nodes,
  `integrity=ok`, sha256 recorded, 14-day retention. Restore drill: copied the backup to
  `/tmp`, opened it, `verify_memory` → True, 1,593 live nodes.
- Scheduler: `backup-loop.sh` (6-hourly) running detached (pid 9259). It does not survive
  a container restart — the gate's freshness check (36h) exists so that failure is loud.
- Anchors: `NEURAL_MESH_ANCHORS=/opt/data/neural-mesh/anchors.jsonl` added to
  `/opt/data/.hermes/.env`; takes effect on the next gateway start. Until then
  `mesh_verify` reports `anchored=False`, which is the honest state.
- Calibration: `docs/memory/injection-calibration.md` (populations, thresholds, result).
- Node-growth check: due 24h after the flip — not yet evidence, not yet claimed.

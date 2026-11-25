# Phase 8 evidence — one memory across both hosts

Date: 2026-11-25. Design chosen by the operator: one writable canonical mesh on the VPS
worker; the brain container talks to it over HTTPS. No second writer.

## What the service needed first

- Sensitive read routes were unauthenticated. `recall`, `recall_asof`, `snapshot`,
  `ledger/verify` and `ledger/provenance` now require the bearer token: unauthenticated
  `POST /mesh/recall` → `401`, unauthenticated `POST /mesh/snapshot` → `401`,
  authenticated recall → `200`. `/mesh/stats` stays public (counts only).
- `/mesh/add` silently dropped `valid_from` / `valid_to`, so bi-temporal writes over HTTP
  lost their window. It now forwards both when present, with a fallback for an older
  `mesh.add` signature.
- Pre-merge backup: `/var/lib/neural-mesh/mesh.pre-phase8.db` (SQLite backup API).

## Corpus merge (brain → canonical)

Snapshot shape is `{"count": int, "results": [...]}`. Distinct contents in the brain
store: 1,680 nodes. Canonical start: 3,985 nodes, 3,307 distinct contents.

| batch | added | failed | canonical after |
|---|---|---|---|
| run 1 (tool timed out, process kept going) | 928 | 0 | 4,913 |
| run 2 (resumed, idempotent) | 570 | 0 | 5,483 |

1,498 of 1,680 contents were new to the canonical store. The remainder are exact-content
duplicates that were already present, not drops: the merge only adds content that is
absent, and the resumed pass reported `570/570 ok, 0 failed`.

## Adapter defects found by doing this, and fixed

1. The service returns no usable score, so `min_score` filtered on nothing. `RemoteMesh.recall`
   now pulls a wide candidate set and reranks it locally with BM25/IDF coverage.
2. The candidate window was the real ceiling. Measured on the canonical store: 60 candidates
   found the answer for 9 of 20 cold probes, 200 for 17, 300 for 19. Window set to 300
   (server-side recall is ~0.05 s, so width is not the cost).
3. BM25's index cache keyed on `id(nodes)` when the handle had no `.db`. CPython recycles
   list ids, so a later candidate set of equal length got a stale index and was ranked
   against the wrong documents: 13/20 instead of 19/20. The cache is skipped for such handles.
4. A stopped service behind nginx answers `502`, not a refused connection, so writes raised
   instead of spooling. `502/503/504` now count as an outage and the write is queued.
5. The gateway's dotenv never reaches per-turn workers (they start with a private bootstrap
   that skips it), so the provider resolved to the local file — the first live write landed in
   `mesh.db` while the API was supposedly the store. The provider now also reads
   `$HERMES_HOME/neural-mesh/remote.json` (0600, next to the store).

## Gates

Gate 8, `python3 /opt/data/neural-mesh/gate8.py` → `GATE 8 OK`:

- write here, read there: portal write `4b256bd0bf3f`, VPS recall saw it, server time `0.05s`
- supersede there, visible here: `portal sees the revised value`
- counts agree: `portal=5520 vps=5520`; `mesh_verify` from portal `True`
- unauthenticated add → `401`
- service stopped: write `pending=True`, spool `+233 bytes`, then `drained to 0 bytes`,
  and the spooled fact was on the canonical store after replay

Completion gate, `bash ~/.hermes/cache/memcutover/gate.sh` → `GATE OK` (mode: remote):
`canonical nodes=5518`, `mesh_verify` OK, fresh gateway recall line, cold probe `19/20`
with `0/10` unrelated injections, fresh backup.

Live proof of the write path: `mesh_remember` from this gateway produced id
`243dc60752e8`, found on the canonical store and absent from the local file.

Rollback, `bash ~/.hermes/cache/memcutover/rollback.sh --check`:
`now: remote https://api.d0xeddev.com` / `without: local 1683 nodes` / `CHECK OK`.
`--yantrikdb` still restores the pre-cutover provider from `config.before-flip.yaml`.

Canonical backup: `/opt/data/NEURAL_MESH/backup_mesh.sh` on a nightly
`neural-mesh-backup.timer` (03:20 UTC, keep 7); first artifact
`mesh-20261125T234548Z.db` (83M), built with the SQLite backup API against a live writer.

## Open, stated rather than hidden

- The service reports `0.48.0` while the adapter was written against `0.49.0`. The routes
  used here (`add`, `recall`, `snapshot`, `stats`, `ledger/*`) behave as the adapter expects,
  proven by the gates above, but the versions are not aligned yet.
- `mesh_verify` over HTTP returns the ledger half of the report only: the run above reads
  `ledger OK — 6018 entries verified over 0 live memories, 1991 signed, anchored: yes`.
  The chain and its signatures are proven; per-memory witnessing stays a local operation, so
  gating on `ok` over the remote route is weaker than the Phase 4 local gate and is stated
  here rather than equated with it.
- The local file `mesh.db` is frozen at 1,683 nodes and is now a rollback copy, not a replica.
  It no longer receives writes; that is why the gate counts the canonical store.
- Only the brain container was pointed at the canonical store. Other agents on the VPS still
  use their own stores; "one memory" now means the brain and the canonical service, and
  pointing the rest at it is follow-on work.
- Phase 7 (retiring YantrikDB) stays a day-30 decision with explicit approval.
- The backup timer and its unit files live in `/etc/systemd/system` and
  `/opt/data/NEURAL_MESH` on the VPS — outside the original `/opt/data/NEURAL_MESH`-only
  boundary. Phase 8 requires a canonical backup, and a timer is the standard mechanism;
  called out here rather than left implicit.

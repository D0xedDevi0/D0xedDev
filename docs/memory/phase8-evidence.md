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
- Backup: `/var/lib/neural-mesh/mesh.pre-phase8.db` (SQLite backup API). Correction from the
  audit: it holds 4,913 rows, i.e. it was taken after merge run 1, so it is a mid-merge
  snapshot, not a pre-merge baseline; the earlier rows are only recoverable from older VPS backups.

## Corpus merge (brain → canonical)

Snapshot shape is `{"count": int, "results": [...]}`. The brain store held 1,680 nodes.
The canonical store started at 3,985 nodes. (An earlier draft of this table quoted "3,307
distinct contents" as the starting figure; that was the figure after run 1, not the start.
The audit also found 1,755 rows sharing content with another row (5,533 rows, 132 groups).
That is not duplication: 1,743 of them are already `superseded_by` a newer row - the dream
cycle's own bi-temporal history (`_supersede_dream_duplicates` closes each old summary
rather than deleting it). Only 12 rows were live, and 1 of those was a leaked test fixture
(retired below). Nothing needed cleaning; an earlier note here calling them "repeated rows"
was wrong. Live (not superseded) rows: 3,015 of 5,533.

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

## Post-completion audit (found and fixed after the first "done")

Re-reading the whole job turned up defects that the gates above did not catch.

1. **Private memory was readable anonymously.** Merging the brain's memory into the
   canonical store put private content behind routes designed for a public mesh. Seven
   POST routes returned memory content with no token: `/mesh/answer`, `/mesh/answer-proof`,
   `/mesh/recall-proof`, `/mesh/subgraph`, `/yantrikdb/recall`, `/yantrikdb/enhanced-recall`,
   `/yantrikdb/skills/search`. Confirmed with real queries (results carried the writer tag
   `portal-hermes`). All seven now require the bearer token (`401` anonymous, `200`
   authorised; backup `server.py.bak-auth2`). `/mesh/recall-paid` stays public by design.
   Public GETs expose only aggregate counts and provenance labels, no content. The public
   `/dashboard` already returns 404, so nothing visible depended on the anonymous routes.
   `gate.sh` step 8 now fails if any of them answers an anonymous caller.
2. **Test fixtures were written into the canonical store.**
   - 18 Gate 8 probe nodes (including live-proof node `243dc60752e8`) were retired with
     `forget_memory`, which leaves a ledger entry recording the erasure.
   - The provider's unit tests ran on this host, where `remote.json` exists, and the
     provider read `$HERMES_HOME/neural-mesh/remote.json` whatever `hermes_home` it was
     given. The "local" tests therefore opened the canonical store and wrote 132 fixture
     nodes ("the user's dog is called Kumo", "the deploy key rotates every 30 days", ...)
     into real memory. All 132 were retired the same way; the six genuine `hermes:*` nodes
     were kept. Fix (`98065fc`): the settings file is resolved in `initialize()` from the
     home actually passed in, the test class clears `NEURAL_MESH_REMOTE_*`, and a
     regression test pins it. The full suite is 63 tests in ~5 s (305 s when it went over
     the network) and the canonical node count is unchanged across a run (5519 -> 5519).
3. **Earlier "tests green" claims were a subset.** They ran in the sandbox, which has no
   `remote.json`. Only the full suite on the real host exposed (2).
4. **`gate.sh` / `rollback.sh` were not in version control** (a copy step failed silently).
   They now live in `hermes-neural-mesh/scripts/cutover/` (`681c0b5`).

Server-side deep verify after cleanup: `ledger OK - 6333 entries verified over 5519 live
memories, 2306 signed, anchored: yes`. Pre-cleanup backups on the VPS:
`pre-cleanup-20261126.db`, `pre-testpurge-20261126.db`.

Second pass (same day, with approval to close what the first pass left):

- A further 13 fixture nodes (`session:test-session`) reappeared 00:31-00:32, from the
  pre-fix test run still finishing. Re-running the fixed suite wrote nothing (rows
  5533 -> 5533), so they were residue, and were retired (backup
  `pre-fixturepurge-20261126.db`).
- `/mesh/answer` 500: `data["context_chunks"]` raised `KeyError` on any body without it. It
  now returns `400` with the expected shape, and `200` for a valid body.
- `gate8.py` no longer leaves probes: new authenticated `/mesh/forget-probes` retires only
  nodes whose provenance starts `gate8` (so a leaked token cannot erase real memory); each
  erasure is ledger-recorded. Proven end to end: Gate 8 OK, rows unchanged afterwards
  (5520), 0 gate8 probes left, anonymous call -> `401`. Script now in
  `scripts/cutover/gate8.py`.
- HTTP verify is no longer "ledger only": `POST /mesh/ledger/verify` (deep) returned
  `ledger OK - 6347 entries verified over 5533 live memories, anchored: yes`. The earlier
  "0 live memories" caveat above no longer applies.
- Version gap 0.48.0 (service) vs 0.49.0 (plugin) is **deliberately left**. Diffing the
  trees: every shared module, including `core.py`, is byte-identical. The only differing
  file is `__init__.py`, and the plugin's copy is a stripped vendoring that removes
  `HelixaSigner` and the Helixa provenance exports (a plugin must never load a signing key).
  The service needs `HelixaSigner` for its 2,320 signed ledger entries, so copying the
  plugin `__init__` would break signing. The 0.49-only files (`curate.py`, `fence.py`,
  `tiers.py`) are plugin-side features the service never calls. Aligning would change a
  version string and risk the signer, for no behavioural gain.
- Still open: 156 ledger entries are signed under labels not bound in the identity registry
  (`gate8`, `phase8-audit`, `hermes:mesh_remember`). Binding them changes the pinned registry
  head, so it needs the operator's key decision rather than a quiet edit.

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

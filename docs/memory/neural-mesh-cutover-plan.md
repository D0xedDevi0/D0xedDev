# NEURAL_MESH as the primary memory provider — end-to-end cutover plan

Status: ready to execute. Owner: D0xedDev. Written 2026-11-25.
Companion: `goal-prompt.txt` in this directory is the paste-ready `/goal` invocation.

---

## 1. Objective

Hermes' `memory.provider` slot runs **NEURAL_MESH** instead of YantrikDB, on a mesh that is
current, verified, backed up and observable — with every YantrikDB memory either migrated,
reclassified or explicitly discarded, and the original store archived intact.

Done means all of the following are true at the same time:

1. `~/.hermes/config.yaml` has `memory.provider: neural-mesh` for every active profile.
2. `hermes memory status` reports `neural-mesh` installed and available.
3. `~/.hermes/neural-mesh/mesh.db` holds the migrated corpus; node count is recorded and every
   gap against the export is classified (duplicate / quarantined / empty), never unexplained.
4. A fresh process, with `sessions/` cleared so `session_search` cannot answer, recalls facts
   that only existed in YantrikDB.
5. `mesh_verify` passes and the provenance ledger has an anchor file outside the store.
6. Injection floor is calibrated on the real corpus (relevant queries inject, unrelated ones
   return nothing).
7. YantrikDB's store is archived: tar + sha256 + copy on the VPS, plus a restore command that
   has been dry-run once.
8. The production `neural-mesh.service` on the VPS runs the same code as the plugin
   (v0.49.0), or a written decision says it stays pinned and why.
9. Both agents share one memory: the portal agent and the VPS worker read and write the same
   mesh, proven by a write on one host recalled and superseded on the other (Phase 8).

## 2. Non-goals

- No change to MEMORY.md / USER.md — they stay the always-on built-ins.
- No re-litigation of YantrikDB's feature set; it is being replaced, not fixed.
- No deletion of the YantrikDB plugin or its data during the cutover. Retirement is a
  separate, later step (Phase 7), only after 30 days of clean operation.
- No new dependency in the mesh: stdlib only, no compiled binary, no credential loading.

## 3. Ground truth (verified 2026-11-25, do not re-derive without checking)

| Thing | Value |
|---|---|
| Core repo | `D0xedDevi0/NEURAL_MESH`, `master` @ `b447dab5`, annotated tag `v0.49.0` |
| Plugin repo | `D0xedDevi0/hermes-neural-mesh`, version `0.49.0`, vendored from `b447dab5` |
| Provider name | `neural-mesh` (the string used in `memory.provider`) |
| Store | `$HERMES_HOME/neural-mesh/mesh.db` + `config.json` (settings live there) |
| Tools exposed | `mesh_remember`, `mesh_recall`, `mesh_curate`, `mesh_asof`, `mesh_stats`, `mesh_verify`, `mesh_provenance` |
| Provider config | `recall_top_k`, `store_turns`, `inject_min_score` |
| Write gating | automatic writes only when `agent_context == "primary"`; cron/subagent turns are skipped by design |
| Prod service | VPS `neural-mesh.service`, `WorkingDirectory=/opt/data/NEURAL_MESH`, @ `80276e7c` = **v0.48.0** (system python, no venv) |
| Catalog | PR `#160016` open (0.49.0); `#159785` stale (0.48.0 re-pin), still open |
| Hermes commands | `hermes memory setup` / `status` / `off`, `hermes plugins install <name>`, `hermes config set memory.provider <name>` |
| YantrikDB store (LIVE) | **`/opt/data/yantrikdb/memory.db`** — verified 2026-11-25 from the running gateway's open file handles (pid 299), not from the default-path code. `HERMES_HOME=/opt/data`; `memory.provider: yantrikdb` at `/opt/data/config.yaml:132`; 67,485,696 B, 1,715 memories, WAL 8.5 MB, `integrity_check=ok`, sha256 `e5da1af8…b7d6`. No `yantrikdb.json` override exists |
| YantrikDB stores (profiles) | alpha 66 · community 8 · content 67 · ops 86 · research 2 — separate `profiles/<name>/yantrikdb-memory.db` files, **out of scope** for the default-profile cutover (79 memories in 5 profile namespaces) |
| YantrikDB format | **SQLite in WAL mode**, opened by a Rust engine (`rusqlite` bundled in `_yantrikdb_rust.abi3.so`). A stdlib `sqlite3` connection in the *same process* makes the engine refuse to write (POSIX locks are per-process), so export read-only and cross-process |
| YantrikDB schema | `memories(rid, namespace, type, text, importance, created_at, metadata, domain, consolidation_status, prior_rid, resolution_kind)`; also `record_revisions`, `memory_entities`, `claims`, `entities`, `edges`, `conflicts`, `tasks`, `meta` |
| YantrikDB exporter | ships in the engine wheel: `yantrikdb/atlas/export_atlas.py` — opens with `mode=ro` + `query_only`, never loads models, refuses encrypted stores, never widens a file to its parent directory |
| Encrypted stores | if `meta.encryption_enabled = '1'` the raw exporter cannot decrypt and must refuse — that is a stop condition, not a workaround |

## 4. Phases

Each phase ends in a **gate**: a command that exits 0 or the phase is not done. Do not start a
phase until the previous gate is green. Every phase is independently reversible.

### Phase 0 — Freeze, inventory, rollback kit (no mutations)

1. **Identify the host that actually serves this agent.** Two Hermes homes exist: the
   portal/agent container (the one whose provider block this session is running under) and the
   VPS worker, whose `~/.hermes/config.yaml` says `provider: holographic` and therefore is *not*
   the YantrikDB holder. Gate 0 fails if the chosen home's config does not name yantrikdb —
   migrating a store the agent does not read proves nothing.
2. Record the current state, so rollback is a fact and not a hope:
   - `hermes memory status` and `hermes profile list`
   - `cp -a $HERMES_HOME/config.yaml $HERMES_HOME/cache/memcutover/config.before.yaml`
   - resolve the store from the **running process**, not from default-path code:
     `ls -l /proc/$(pgrep -f 'hermes gateway run')/fd | grep -i yantrik` names the file the
     gateway actually has open. Here that is `/opt/data/yantrikdb/memory.db` — the plugin's
     code default (`$HERMES_HOME/yantrikdb-memory.db`) is a different string and would have
     pointed at a file that does not exist. Record path, size, mtime and open WAL.
3. Snapshot the YantrikDB store cold, with the gateway idle. The store is SQLite in WAL mode,
   so the `-wal` and `-shm` sidecars are part of it:
   - `sqlite3 <db> ".backup '<dest>'"` (a `.backup` folds the WAL in and is preferred), or,
     with sqlite3 absent, copy `<db>`, `<db>-wal` and `<db>-shm` together while nothing writes.
   - `sha256sum <dest>` into `store.before.sha256`.
   - Never open the store with stdlib sqlite3 from the process running the engine: the engine
     detects the second connection and refuses to write.
4. Create `$HERMES_HOME/cache/memcutover/` holding `export.jsonl`, `export.meta.json`,
   `store.before.sha256`, `config.before.yaml`, `recall_probe.json`, `gate.log`.
5. Write the probe set **now**, before any import: 20 questions with known answers (project
   paths, wallet addresses, service ports, conventions, preferences) and 10 deliberately
   unrelated questions. Answers come from the export, not from this session's context.

**Gate 0:** `sha256sum -c store.before.sha256` passes, the config copy exists, the probe set
has 20 + 10 entries.

**Rollback:** nothing changed; delete the cache directory.

### Phase 1 — Make NEURAL_MESH current, and prove it

1. Confirm the three versions agree — core tag, `plugin.yaml`, `neural_mesh.__version__` — and
   that `PROVENANCE.md` pins the commit the plugin actually vendored.
2. If core moved past `b447dab5`: push core first, re-vendor, re-pin `PROVENANCE.md`. Never
   blanket-copy vendored files: the plugin's `__init__.py` deliberately strips `integrations/`
   and adds lazy loaders, and a blind copy re-introduces a credential-loading import.
3. Run the plugin suite offline: `python -m pytest -q tests` in the plugin directory.
4. `hermes memory status` — the provider must show installed + available. This is the only
   cheap check that the module actually imports inside Hermes.
5. Decision point, written down either way: deploy v0.49.0 to the VPS service or pin prod at
   v0.48.0 deliberately. If deploying: fetch + checkout `b447dab5` on the VPS, restart
   `neural-mesh.service`, hit `/health` and `/mesh/health`, record the reported version.

**Gate 1:** plugin tests green; `hermes memory status` shows available; the prod decision is
recorded with the reached version (and `/mesh/health` says 0.49.0 if deployed).

**Rollback:** prod stays on `80276e7c`; no config touched.

### Phase 2 — Export YantrikDB without touching it

1. Use the exporter the engine already ships rather than hand-rolling SQL:
   `python -m yantrikdb.atlas.export_atlas --stores <resolved db file> --out <dir>`, or copy
   that script out of the wheel (`yantrikdb/atlas/export_atlas.py`) and run it on a bare
   interpreter. It opens `mode=ro` + `query_only`, never imports the engine, never loads
   embeddings, and refuses to widen a file to its parent directory.
2. Its memory query is the contract to reproduce if the script is unavailable:
   `SELECT rid, namespace, type, text, importance, created_at, metadata, domain,
   consolidation_status, prior_rid, resolution_kind FROM memories
   WHERE COALESCE(consolidation_status,'active') != 'tombstoned' ORDER BY rid` — with the
   column list intersected against `PRAGMA table_info` so a schema drift degrades to fewer
   fields instead of an error. Include `record_revisions`, `memory_entities` and `claims`
   so a later audit can reconstruct supersessions.
3. Emit `export.jsonl` (one record per memory) and `export.meta.json` (total count,
   per-namespace counts, timestamp range, source sha256, engine version, `encryption_enabled`).
4. Classify before importing: exact duplicates, near-duplicates (token overlap >= 0.85), and
   the known junk classes seen this week (role-substitution noise, tool chatter,
   `User said:` blobs). Keep the classification in `export.meta.json` so Phase 3 can prove
   every dropped record was classified rather than lost.

**Gate 2:** `export.jsonl` line count == sqlite count == sum of per-namespace counts, and the
source sha256 is identical before and after the export.

**Rollback:** delete the export; the source was never opened for write.

### Phase 3 — Dress rehearsal into a scratch store (no live impact)

1. Build `$HERMES_HOME/cache/memcutover/mesh.rehearsal.db` with the plugin's own engine, not a
   hand-written INSERT: drive every record through `mesh_curate` (or `mesh_remember` when
   curation classifies it as a plain new fact) so the write path — ADD / UPDATE / NOOP /
   QUARANTINE, restatement detection, compound splitting — is the same one production will use.
2. Import in `created_at` order, oldest first, carrying `valid_from` = original timestamp, so a
   later correction supersedes an earlier value instead of both reading as current. Prefix each
   record's provenance with `imported:yantrikdb:<rid>` — the ledger attests from the import
   moment only and must never imply the earlier history was verified.
3. Measure: imported, duplicates collapsed, quarantined, rejected, and the reason for each
   rejection. Nothing is allowed to be silently dropped.
4. Run the 20-question probe against the rehearsal store with `mesh_recall`, plus the 10
   unrelated questions. Score both arms. If recall fails, fix ingest (splitting, fencing,
   identity tokens) here, not in production.
5. Sweep for `User said:` and raw-turn blobs: the count in the rehearsal store must be 0.

**Gate 3:** rehearsal node count is within the recorded expectation, 0 unexplained drops,
`>= 18/20` probe hits, `0/10` unrelated injections, 0 raw-turn nodes.

**Rollback:** delete `mesh.rehearsal.db`.

### Phase 4 — Cutover (the only mutating step, scripted to survive a restart)

Restarting the gateway kills the session that runs this phase, so the flip is a detached
script, not an interactive command. `scripts/memcutover/cutover.sh` must:

1. `hermes config set memory.provider neural-mesh` (on the profile the gateway actually runs).
2. Copy the rehearsal store to `$HERMES_HOME/neural-mesh/mesh.db` only after confirming the
   target does not already hold newer live data; write `config.json` with
   `recall_top_k` / `store_turns` / `inject_min_score` set to the calibrated values.
3. Start a watch loop: after the restart, the first session must show
   `Memory provider 'neural-mesh' registered (7 tools)` and `activated` in the log.
4. Notify: write a status line to the operator chat with the store path, node count and the
   version reported by `hermes memory status`.

Run it with `nohup ... &` and `/goal wait <pid>` so the loop parks instead of polling.

**Gate 4:** the gateway is back, `hermes memory status` reports `neural-mesh` as the active
provider, and the log line above is present for the new process.

**Rollback (under 60 seconds):** `hermes config set memory.provider yantrikdb` + restart. The
YantrikDB store was never modified, so nothing is lost.

### Phase 5 — Verify from a cold start (new session, not this one)

The proof has to come from a process that never saw this conversation:

1. Clear `sessions/` for the profile (session_search can otherwise answer from transcripts and
   fake a working provider).
2. In a fresh session, ask the 20 probe questions. `>= 18` correct.
3. Ask the 10 unrelated questions; no memory injection may appear in the system prompt block.
4. `mesh_verify` returns OK; `mesh_stats` node count matches the cutover number.
5. Kill and restart once more, then repeat one probe question — proves durability, not cache.

**Gate 5:** `scripts/memcutover/gate.sh` exits 0. It checks, in order: config value; store
exists; node count >= recorded; `mesh_verify` OK; log line present since the last gateway
start; probe score in `recall_probe.json`.

**Rollback:** Phase 4 rollback, then investigate offline against the rehearsal store.

### Phase 6 — Harden so it keeps working (first 72 hours)

1. **Anchor the ledger.** `NEURAL_MESH_ANCHORS` must point at a file *outside* `mesh.db`
   (default suggestion: `$HERMES_HOME/neural-mesh/anchors.jsonl` on host-local storage, copied
   daily to the VPS). Without it `mesh_verify` proves nothing about rewrites.
2. **Back up daily.** Cron: `sqlite3 mesh.db ".backup .../mesh-$(date +%F).db"` + `sha256sum`,
   keep 14 days, copy to the VPS. Restore dry-run once into `/tmp` and query it.
3. **Health, both layers.** Host: `mesh_stats` node count + `mesh_verify`. Service:
   `curl /mesh/health` on the VPS. Alert only on failure — no chatty heartbeats.
4. **Watch for the silent-write failure.** The provider is called from three threads; a
   thread-bound handle raises `ProgrammingError` inside `sync_turn`, which is swallowed by
   design. After 24h, the node count must have grown from real conversation. If it has not,
   the write path is broken even though nothing errored.
5. **Injection calibration on the live corpus.** Sweep `inject_min_score` (absolute) and the
   relative floor over the 20 relevant + 10 unrelated probe questions; pick a value where all
   10 unrelated return nothing and at least 18 relevant hit. Record the sweep table in the repo
   so the setting is reproducible, not a vibe.
6. **Trim the junk.** Dismiss or block the conflict class that produced 40 role-substitution
   false positives; if the engine still rejects `dismiss`, record that as a known defect and
   stop feeding that agenda.

**Gate 6:** anchor file exists and is non-empty; a restore from backup was queried
successfully; node count grew over 24h; calibration table committed.

### Phase 7 — Retire YantrikDB (day 30, separate decision)

1. Archive: `tar czf yantrikdb-store-2026-11-25.tar.gz <store dir>` + sha256 + copy to the VPS
   and one off-host location. Keep the export JSONL alongside it.
2. Dry-run the restore command in a scratch HERMES_HOME and confirm the memories come back.
3. Only then `hermes memory off` for YantrikDB leftovers, uninstall the plugin
   (`hermes plugins uninstall yantrikdb`), and delete its namespace data.
4. Update the memory-provider skill and the docs with what the cutover actually taught.

### Phase 8 — One memory across both agents (portal + VPS worker)

Three memory stores exist today, not one: the portal agent's YantrikDB store, the VPS worker's
`holographic` store (`~/.hermes/holographic.db`, 65 KB, last written 2026-04-24), and the mesh
the plugin will create. "One memory" means two of those die.

Only one design satisfies the literal requirement. Pick in Gate 8, before building:

| Design | What "one memory" becomes | Cost |
|---|---|---|
| **A. Canonical mesh service + remote provider** | literally one SQLite file; both agents read and write the same rows | an HTTP backend in the plugin: the seven tools over `/mesh/add`, `/mesh/recall`, `/mesh/recall_asof`, `/mesh/ledger/*`; token auth; the service becomes a dependency |
| **B. Native federation** (`/mesh/federation/sync`) | two stores exchanging facts on a query schedule, rep-gated and x402-priced, eventual | config only, no code; each host keeps its own truth and recall differs by host |
| **C. Snapshot replication** | VPS gets a read-only copy | trivial; VPS-origin memories are lost unless a push job exists |

Recommendation: **A**, canonical on the VPS (always-on, already runs `neural-mesh.service`).
Build card, with the adapter already landed and unit-tested: `phase8-remote-backend-spec.md`.
B is defensible only if "both agents aware of each other" is enough — it is not "one memory"
and must never be described as one.

Steps for design A:

1. Harden the service before exposing it: `NEURAL_MESH_API_TOKEN` set (write routes are
   already auth-gated), localhost bind plus WireGuard/Tailscale, rate limit kept, CORS empty.
2. Write the remote backend: `NEURAL_MESH_REMOTE_URL` + token, implementing the provider surface
   over HTTP, with a local spool for writes while the service is unreachable - replay on
   reconnect and report a loud status while the spool is non-empty. Silence is the failure mode.
3. Migrate both leftovers into the mesh: portal YantrikDB via Phases 2-3, VPS `holographic.db`
   exported read-only the same way, both tagged with import provenance.
4. Cross-host proof (Gate 8): write a fact on the portal agent, recall it on the VPS agent
   within 2s; supersede it on the VPS and confirm the portal agent sees the new value with the
   old one closed; `mesh_verify` clean on both; node counts identical.
5. Decide and test the outage behaviour: service down -> writes spool and the agent says so;
   never a silent drop.

**Gate 8:** the cross-host transcript with commands and outputs, identical node counts, and an
unauthenticated POST to `/mesh/add` rejected.

**Rollback:** repoint the VPS provider to `holographic`; the mesh and its service keep running.


## 5. Failure modes to design against

| Symptom | Real cause | Guard |
|---|---|---|
| Provider loads, nothing is ever remembered | thread-bound sqlite handle; `sync_turn` exception swallowed | per-thread handles + a worker-thread write/read regression test |
| Works in chat, empty in cron | `agent_context != primary` skips writes by design | expected; never judge the write path from a cron run |
| One-shot `hermes -z` loses the last turn | post-turn daemon write does not flush before exit | verify with a long-lived session, not a one-shot |
| Agent "remembers" without a provider | `session_search` answers from transcripts | clear `sessions/` before the recall proof |
| Fix appears not to work | a stale copy of the plugin is loaded | search the running copy for a distinctive new symbol |
| `hermes config set` hits the wrong profile | it writes the *active* profile, `HOME=` does not relocate it | `hermes -p <profile>`, then read the live config back |
| Injection floods every turn | no precision floor on a tiny store | calibrate `inject_min_score` on the real corpus |

## 6. Stop conditions (ask, do not improvise)

- The export count disagrees with the store count and cannot be reconciled read-only.
- `meta.encryption_enabled = 1`: the store is encrypted, the raw exporter cannot read it, and
  migration would need an engine-side keyed snapshot — a different plan.
- The probe score is below 18/20 after ingest fixes, i.e. the migration genuinely loses facts.
- The flip would need a schema change or a hand-written INSERT into `mesh.db`.
- Anything requires deleting YantrikDB data before Phase 7.
- The prod deploy would need a different interpreter or new system dependencies.

## 7. Artifacts this plan produces

- `docs/memory/neural-mesh-cutover-plan.md` (this file)
- `docs/memory/goal-prompt.txt` (paste-ready `/goal`)
- `scripts/memcutover/{export_yantrik.py,import_mesh.py,gate.sh,cutover.sh,calibrate.py}`
- `cache/memcutover/` on the host: export, meta, probes, calibration table, gate log
- Plugin/core commits: re-vendor pin (if any), cutover scripts, runbook
- A written prod-deploy decision with the version reached

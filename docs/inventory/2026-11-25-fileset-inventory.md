# D0XEDDEV fileset inventory — 2026-11-25

Scope: every tree this agent can see on both hosts. Method: `scripts/inventory_tree.py`
(names, sizes, modes, mtimes, git state — never file contents). Raw data:
`cache/inventory/opt-data.json`, `cache/inventory/vps-opt-data.json` (sandbox) and
`/opt/data/cache/inventory/vps-opt-data.json` (VPS).

## Size map

Local sandbox `/opt/data` — 12.1 GB apparent, 267k files (6.96 GB / 37.9k files after
excluding `node_modules`, `.venv`, `.git`, `dist`, caches):

| where | size | what |
|---|---|---|
| D0XEDDEV-private/node_modules | 2.2 GB | dev deps for the app plane |
| .config/nak | 2.0 GB | two 1 GB LMDB `data.mdb` (hints, kvstore) |
| music/ | 1.7 GB | album WAV masters + mixes |
| cache/ | 1.5 GB | 24.2k files: rea provider clones 545 MB, builder-chromium 698 MB |
| work/never-sleeps-video | 1.0 GB | rendered album video + intermediates |
| D0XEDDEV-private/devio-x402-server/node_modules | 542 MB | second dep tree in the same repo |
| .git dirs (16 repos) | ~700 MB | D0XEDDEV-private 156 MB, hindsight 207 MB, BASEDD00M 154 MB |

VPS `/opt/data` — 4.4 GB apparent, 2.24 GB / 10.7k files scanned:

| where | size | what |
|---|---|---|
| actions-runner | 435 MB | incl. a 114 MB tarball that is no longer needed |
| work/never-sleeps-video | 369 MB | duplicate of the local render |
| .foundry | 280 MB | forge/cast v1.8.3 (legitimate toolchain) |
| harness | 256 MB | BASEDD00M test harness checkout |
| hermes-events/events.jsonl | 149 MB | append-only ingest log, unbounded |
| looper-voice/models | 88 MB | kokoro int8 |

## Repositories (16 local, 1 on the VPS)

All clean except `suno-mcp` (3 untracked). One repo has **no remote**: `/opt/data/nonslop`
(15 files, "VIGIL closed") — it exists on this disk only.

Notable duplicates that cost space and cause confusion:

- `cache/gast` — a full `NousResearch/hermes-agent` clone, 27,662 tracked files, sitting at
  the v0.48.0 re-pin commit. This is where stale PR #159785 came from.
- `tmp/d0xed-architect-review` (180 files) vs `d0xed-architect` (181 files) — same repo, two checkouts.
- `worktrees/mesh-v048` — a NEURAL_MESH worktree still on `ops/v048-release-readiness`.

## Credentials

364 credential-shaped paths locally, 149 on the VPS. After removing template/test/fixture
noise and source files whose *name* merely contains "token" or "secret", the real set is small:

**Tracked in git (the one that matters)**

- `D0XEDDEV-private/scripts/og-snapshot/signer3.secret.json` — contains `address`, `WARNING`,
  and `pk_hex` (a 0x-prefixed 32-byte private key). **Tracked since `4b653fae` (2026-08-07).**
  Address `0xc60CeB40e4CfD32E6F22C639f9Da055d97Bc26f1` — one of three owners of the DEVIO v2
  2-of-3 Safe (`vault-signers.json`, threshold 2, status `PREDICTED_ONLY — not broadcast`).
  Live balance: **0 ETH**. So: real key, real authority, no funds today, and a 2-of-3
  threshold means it cannot move anything alone. The file's own note claims the key is
  "secure offline" — it is committed, so that sentence is false.
- `D0XEDDEV-private/devio-x402-server/.env.test` — tracked, placeholder-grade values.

**Plaintext at the top of `$HOME`, outside every sanctioned store**

- `.env.d0xeddev_populated` (10.6 KB, 0600) — a populated env bundle at `/opt/data` root.
- `.git-credentials` (empty), `.git-credentials-docker-data` (75 B),
  `.git-credentials-offload` (71 B) — three credential-helper files, from three different eras.
- `.hermes/gh_token` (40 B) — the classic PAT; verified dead (401) earlier today.
- `D0XEDDEV/.env` (3.1 KB), `NEURAL_MESH/.env` (870 B, correctly gitignored),
  `sibyl-memory/credentials.json` (493 B).
- VPS: `NEURAL_MESH/.env` plus **six** dated backups (`.env.bak-*`, `.env.pre-048.bak`) —
  rotation history is being kept as files, so old secrets never die.
- VPS: `algorand-x402/server/.env` is mode **0644**.

## Release drift

`neural-mesh.service` on the VPS is **running v0.48.0**: `WorkingDirectory=/opt/data/NEURAL_MESH`,
HEAD `80276e7c`, `pyproject` version `0.48.0`, system python (no venv). Master is four commits
ahead and tagged `v0.49.0`. The tag exists; the deployment does not.

## Ranked actions

1. **Rotate signer3 before any vault broadcast**, and scrub it from history at that point
   (`git filter-repo` on a private repo is cheap now, expensive after a leak). The Safe is not
   deployed, so this costs nothing but a redeploy of a predicted address.
2. **Decide the prod question**: deploy v0.49.0 to `neural-mesh.service` or state that prod
   stays pinned. Right now the tag and the running process disagree.
3. **Collapse the .env lineage** into the vault + one rendered file per host; delete the six
   `.env.bak-*` copies and the three `.git-credentials*` files after confirming nothing reads them.
4. **Cap `hermes-events/events.jsonl`** (149 MB, append-only) with rotation; it is pure growth.
5. **Investigate `.config/nak`** — 2 GB of LMDB for a component nobody has mentioned since
   Nov 21. If it is dead, that is 29% of the scanned local tree.
6. **Reclaim ~2.7 GB**: chromium builder cache (698 MB), rea provider clones (545 MB),
   runner tarball (114 MB), duplicate video render (369 MB on the VPS), v048 worktrees.

# Sibyl Memory free-tier evaluation — 2026-05-27

Source requested by Cody:

- GitHub: https://github.com/Sibyl-Labs/Sibyl-Memory
- X: https://x.com/sibylcap

## Snapshot

Sibyl Memory is a local-first memory layer for Hermes and Python agents. The repo ships:

- `sibyl-memory-hermes`: SDK plus Hermes plugin adapter.
- `sibyl-memory-cli`: account/bootstrap CLI.
- `sibyl-memory-mcp`: MCP server path.
- `sibyl-memory-client`: SQLite/FTS5 storage client.

The important fit for D0xedDev: memory content stays local on our machine instead of being uploaded to a hosted memory vendor. That matches the existing privacy-first posture and avoids pushing Cody/admin context into a third-party memory-content store.

## Free tier facts from upstream docs

The upstream `sibyl-memory-hermes` README describes the free tier as:

- 2 MB local soft cap
- single device
- all five tiers: HOT, WARM, COLD, REFERENCE, ARCHIVE
- SQLite-backed local storage
- FTS5 search across entities, state, reference, and journal
- multi-tenant isolation

Paid tiers are not required for a first test. The best first move is a free tier/local-first evaluation, not a production cutover.

## Why it could help massively

Potential wins:

1. Better structured recall than flat notes: warm entities, hot state, cold journal, reference docs, archive.
2. Local SQLite + FTS5 means fast private search without embeddings or a hosted vector DB.
3. Hermes-native plugin path exposes tools like `sibyl_remember`, `sibyl_recall`, `sibyl_search`, and `sibyl_list` after activation.
4. Good fit for social-engine memory: strategy learnings, interaction patterns, runbooks, decision receipts, and recap summaries can be indexed without storing secrets.
5. Free tier is enough for a small proof of value before paying or replacing the current holographic provider.

## Safe adoption policy

Do not immediately replace the current holographic memory provider. Run Sibyl as an evaluation lane first.

Rules:

- no secrets in Sibyl trial entries,
- make a config backup before any Hermes memory-provider change,
- install packages only from the pinned PyPI names after checking versions,
- do not paste credentials into repo files,
- do not commit `~/.sibyl-memory/credentials.json`,
- do not commit the local SQLite DB,
- do not store API keys, passwords, private keys, seed phrases, approval phrases, or admin private contact data in Sibyl,
- start with non-sensitive docs/runbooks/social recaps only,
- rollback by restoring the backup config and restarting Hermes.

## Free-tier install/eval commands

Recommended manual activation path:

```bash
python3 -m pip install --upgrade sibyl-memory-hermes sibyl-memory-cli
sibyl-memory-hermes install-plugin
sibyl init
```

`sibyl init` may require browser/account authentication and writes credentials outside the repo at `~/.sibyl-memory/credentials.json`.

## Hermes config shape

Upstream minimal config:

```yaml
memory:
  provider: sibyl
```

For this D0xedDev host, keep a rollback backup first:

```bash
cp /opt/data/config.yaml /opt/data/backups/config-pre-sibyl-memory-$(date -u +%Y%m%dT%H%M%SZ).yaml
```

Then apply the tested config shape from `docs/ops/sibyl-memory-hermes-config.example.yaml` only after package/plugin installation succeeds.

## Proposed phased rollout

### Phase A — local package smoke

- Install `sibyl-memory-hermes` and `sibyl-memory-cli`.
- Run the package smoke/import checks.
- Do not change Hermes provider yet.

### Phase B — plugin discovery

- Run `sibyl-memory-hermes install-plugin`.
- Confirm plugin payload exists under Hermes plugin discovery paths.
- Keep current provider unchanged.

### Phase C — free-tier activation

- Run `sibyl init` when a browser/account flow is available.
- Confirm credentials file exists with safe permissions, without printing contents.
- Confirm free tier/account status without logging tokens.

### Phase D — side-by-side memory trial

- Switch Hermes provider to `sibyl` only after backup.
- Store a non-sensitive test memory.
- Recall/search it.
- Restart Hermes and verify persistence.
- Monitor memory size below the 2 MB local soft cap.

### Phase E — social-engine memory scaffold

Only after D works:

- mirror selected safe social recaps into Sibyl WARM/REFERENCE tiers,
- index docs/social runbooks as REFERENCE entries,
- keep live posting approval gates independent of memory,
- keep receipt files as source of truth.

## Rollback

If anything is degraded:

1. restore the config backup,
2. restart Hermes,
3. leave Sibyl files in place for later inspection or move them aside,
4. confirm existing `memory`, `fact_store`, and `session_search` behavior is back.

Example:

```bash
cp /opt/data/backups/config-pre-sibyl-memory-YYYYMMDDTHHMMSSZ.yaml /opt/data/config.yaml
# restart Hermes using the existing host/container manager
```

## First memories to try

Use public-safe, non-secret content only:

- `category=social_runbooks`, `name=live_run_controller`, body: summary of the live run controller runbook.
- `category=project_state`, `name=social_engine_flip_criteria`, body: bounded live window criteria.
- `category=reference`, `name=phase30_receipts`, body: decision/live-window receipt contract summary.

No secrets. No approval phrase. No admin private contact details.

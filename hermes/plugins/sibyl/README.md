# Sibyl Memory Plugin — INERT SCAFFOLD

**Status: STRUCTURAL PLACEHOLDER — NOT ACTIVE.**

This directory is a verified, loadable but dormant Sibyl-compatible memory
provider for Hermes. It was created during **Phase 1** of the NousResearch
capability-adoption plan (see `/opt/data/nous-tooling/audit/phase1-audit.md`).

## What it is

- A correct `MemoryProvider` ABC implementation (mirrors `hindsight`,
  `byterover`, `holographic` bundled plugins).
- Discoverable by Hermes' real loader at `$HERMES_HOME/plugins/sibyl/`.
- Loadable via both the full `PluginContext.register_memory_provider()` path
  and the isolated loader's `_ProviderCollector` path.

## What it is NOT

- It does **no** network calls, **no** disk writes, and registers **no** tools.
- It is **not** selected as the active memory provider (`memory.provider` in
  config.yaml remains unchanged — built-in memory stays on).
- It will **not** activate even if selected, because `is_available()` returns
  `False` unless `D0XEDDEV_SIBYL_ENABLE=1` is set.

## Two independent guards (dormancy)

1. `memory.provider` in `/opt/data/config.yaml` is unchanged (built-in memory).
2. `SibylMemoryProvider.is_available()` is `False` unless
   `D0XEDDEV_SIBYL_ENABLE=1` is explicitly exported.

## Verification

Contract test (offline, no activation):

```bash
cd /opt/data/nous-tooling
/opt/data/venvs/nous-audit/bin/python tests/test_sibyl_scaffold.py
```

This loads the plugin through the real `plugins.memory` loader and asserts:
- it is discovered,
- it loads as a `MemoryProvider`,
- `is_available()` is `False` without the enable flag,
- no backend/network/disk side effects occur.

## Activation (future, human-approved only — DO NOT do during Phase 1)

Only after explicit review + Phase 2/3 sign-off:
1. Wire a real Sibyl backend inside `SibylMemoryProvider` (replace no-op hooks).
2. Add credentials via `hermes memory setup` (secrets go to `.env`, never
   committed).
3. Set `memory.provider: sibyl` in config.yaml.
4. Test with `D0XEDDEV_SIBYL_ENABLE=1` in a controlled, reversible session.

Until then: leave this scaffold exactly as-is.

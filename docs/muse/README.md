# Muse — the D0xedDev satellite

**Live authority:** [`muse-handoff-ultimate-D0xedDev.md`](./muse-handoff-ultimate-D0xedDev.md) —
everything the satellite holds: identity, pillars, hard rules, format, corrections log, decision model,
onchain risk hierarchy, the hub-counterpart protocol, the read set, the claim protocol, and the held-out test.

**Delivery:** [`muse-handoff-prompt-D0xedDev.md`](./muse-handoff-prompt-D0xedDev.md) — the paste-ready
message that goes into Muse's chat alongside the authority file.

## Superseded — history only, never cite as live

- `muse-satellite-contract-D0xedDev.md`
- `muse-voice-pack-D0xedDev.md`
- `muse-fragment-brief-D0xedDev.md`

These three were folded into the authority doc on 2026-11-07. They are kept so the reasoning is
recoverable, not as a second source of truth. **One authority, one file.**

## Who Muse is

An external satellite on a third-party (Meta) host — a read-only intelligence + planning runtime.
It gets **identity, judgment and a public read set**. It gets **no** secrets, no internal paths, no
write routes, no publishing authority.

Two lanes where it is *in* the loop rather than beside it:

- **§14 independent onchain verification** — public Base RPC, keyless, reads only
- **§15 draft QC** — `PASS | BLOCK | PASS-WITH-EDITS` + the exact diff

## Read set (GET only)

`/health` · `/mesh/stats` · `/x402/trust` · `/mesh/public` · `/mesh/peer/manifest`

`/hermes-ops/*` is explicitly **not** Muse's. It is reachable and unauthenticated — being reachable is
not permission. See §16 of the authority doc.

## Two-repo rule (learned the hard way)

This directory is the **only** copy of the authority in cover. If Muse docs are edited anywhere else
(a local scratch dir, a sandbox `/opt/data/muse/`), the authority splits and the satellite reads the
stale one. Edit here, commit, then hand over.

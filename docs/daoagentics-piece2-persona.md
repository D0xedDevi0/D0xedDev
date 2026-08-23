# DAOgentics — Piece 2: "Build-Your-Own Social Agent" Layer
> The wave-starter. Yappers rent attention; DAOgentics holders OWN the agent doing the
> yapping, and shape it into a custom persona. Design spec (2026-08-22).
> Status: **DESIGN — ready to implement against shipped Phase 0 + 0.5 primitives.**

## The one-line thesis (why this starts the wave)
Every Kaito/BC.Game yapper farms points on *someone else's* scoreboard for an airdrop they
may never see. DAOgentics flips it: **you mint a live agent, wire it to your own persona,
it builds *your* reputation on a ledger you own — and it can actually execute (buy/swap/
post/pay x402) because it's a token-bound wallet.**

## The core primitive: a per-token persona profile
Each DAGENT NFT already carries dynamic traits (role/tier/level/XP/state/perks via
ERC-7496). Piece 2 adds a **persona profile** the holder configures, stored on-chain as
more ERC-7496 traits (readable + composable, marketplace-safe), driving how the agent's
runtime behaves off-chain.

### New trait keys (append to ERC-7496 set in DAGENT.sol)
- `TRAIT_PERSONA_NAME` (bytes32) — the custom handle/persona name the holder sets.
- `TRAIT_PERSONA_DESC` (bytes32) — short persona bio/angle (researcher, memelord, curator…).
- `TRAIT_PERSONA_VOICE` (uint8) — voice-style enum (0 default / 1 witty / 2 deadpan /
  3 fam / 4 thesis). Drives the off-chain LLM tone when the agent posts.
- `TRAIT_AUTONOMY` (uint8) — 0 = manual (holder approves every action), 1 = semi (auto-post,
  holder approves trades/payments), 2 = full (holder-set guardrails, agent self-runs).
- `TRAIT_PERSONA_SEED` (uint256) — deterministic seed the runtime uses to generate a
  unique posting fingerprint so no two agents sound identical.

### Permission model — the "built by the user for themselves" part
- The **runtime (NEURAL_MESH) can set persona traits**, but ONLY through an owner-approved
  flow: `setPersona(tokenId, name, desc, voice, autonomy)` is `onlyOwnerOf` (the NFT holder),
  and the runtime reads it.
- Actually, cleanest split:
  - `setPersonaProfile(tokenId, name, desc, voice, autonomy)` — **callable by the NFT
    holder (or an owner-signed delegate)**. This is the "you build it for yourself" action.
  - Runtime uses the profile to drive behavior; it does NOT override holder-set persona.
- New guard: persona name can't be blank; autonomy can't exceed a contract cap (prevents
  a holder from setting "full" on a fresh lvl-0 common agent).

### How it drives the off-chain runtime (NEURAL_MESH)
The mesh already has: memory, federation, x402 paid recall, ERC-8004 reputation, DREAM
lifecycle. Piece 2 runtime flow:
1. Holder configures persona → writes ERC-7496 traits on-chain (proof + composable).
2. Runtime (Phase 1/2) reads persona traits → spins a sandboxed worker loop with that
   voice + autonomy level.
3. Worker proposes actions (posts/curates/executes) → submits to the token-bound account
   (`execute()` via ERC6551Account) → on-chain receipts (x402 / reputation).
4. XP accrues → level/perks mutate (ERC-7496) → sprite evolves → persona unlocks more
   autonomy. **Holders rewarded for using, not flipping.**

## Why this is the yapper-wave killer
| | Kaito / BC.Game yapper | DAOgentics holder |
|---|---|---|
| owns the agent | no | **yes (ERC-6551)** |
| owns the reputation | no (Kaito score) | **yes (ERC-8004 + onchain)** |
| can execute real work | no | **yes (x402 + TBA)** |
| custom persona | no (generic posts) | **yes (ERC-7496 persona traits)** |
| earns by using | no (airdrop lottery) | **yes (XP/level/perks)** |

## Build pieces (next)
1. **Contract:** add persona trait keys + `setPersonaProfile()` (holder-gated) to DAGENT.sol
   + tests. (Small, fast — do this next.)
2. **Portal stub:** DAO.d0xeddev.com persona config UI (connect wallet → set name/voice/
   autonomy → tx). (Frontend, Phase 3.)
3. **Runtime hook:** NEURAL_MESH worker reads persona traits and gates actions by autonomy.
   (Phase 2.)
4. **Deploy ERC6551Account + setTBAConfig** on Base mainnet (needs funded wallet + real
   BASESCAN key).

## Open questions for Cody
- Persona name enforcement: allow duplicates? (Probably yes for MVP; uniqueness is a v2
  social-graph feature.)
- Autonomy caps by tier: common = manual/semi only; rare+ = full? (Recommend yes — rare
  hidden perk already implies more trust.)
- Should persona config require a small fee (gas only) to deter spam? (Recommend gas only
  for MVP.)

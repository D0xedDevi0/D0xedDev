# DAOgentics — Full Handoff Brief for Quigley / Helixa
> Complete concept + technical state for the D0xedDev "Based Agent Genesis" NFT.
> Author: Cody Center / D0xedDev (@D0xedDevi0). Prepared 2026-08-29.
> Purpose: hand the entire idea to Quigley so he can build, extend, or co-own it as the new agent-NFT wave takes shape.

---

## 1. One-line thesis
Each NFT is a **live, autonomous agent account** whose on-chain pixel sprite, dynamic traits, and real memory are driven by **NEURAL_MESH** — and every agent is linked into the same shared brain. It's not a jpeg; it's a **license to spawn a memory-linked micro-agent** that plugs into the D0xed hub and can actually execute.

## 2. The moat (why it can't be copied)
NEURAL_MESH already ships the exact rails this needs:
- **Federation** (`merge_peer_mesh`, subgraph slices, cross-agent trust)
- **x402 paid recall**
- **ERC-8004 agent reputation**
- **DREAM / sleep lifecycle**

So "agents share a brain and execute" is **assembled from shipped primitives**, not invented. Most projects fake it with metadata JSON; this has a real brain under the hood.

## 3. NFT tech stack (the modern agent-NFT spec)
- **ERC-721A** — gas-flat batch mints.
- **ERC-6551 Token-Bound Accounts** — the unlock. **Each DAGENT NFT *is* a wallet.** It holds DEVIO/ETH, gets tipped, and the owner authorizes it to execute (buy, swap, pay via x402, mint). This is what makes "fully automated agent" real.
- **ERC-7496 Dynamic Traits** — traits/perks live on-chain and mutate on level-up. Frontrun-proof, marketplace-composable, tradeable capability.
- **ERC-5192 Soulbound** — Genesis "Origin" tier is non-transferable. Scarcity + prestige, prevents top-flip collapse.
- **ERC-7007 (zkML AIGC)** — agents can *mint their own verifiable AI-content NFTs*; they author on-chain with provenance.
- **Fully on-chain pixel art** — RLE/palette SVG generated in Solidity. No external metadata server. Pixel art is hot on Base (Dogmies, Pixelated Heroes, fullyonchain.art).

## 4. Tier structure (traits = role + rarity; perks = real capability)
- 🟦 **Common — Workers:** researcher / poster / curator / observer. Base mesh access, 1 action budget/day.
- 🟦 **Rare — Specialists (hidden perks):** free x402 *ultra* recall tier, priority DREAM lane, exclusive daily post slot, full memory export, cross-agent fusion rights.
- 🟦 **Genesis — Soulbound Origin agents:** locked, founder/seed-only, higher budget, mythic centerpieces (ERC-5192).
- 🟦 **Level-up loop (ERC-7496):** XP earned on-chain (activity, mesh contributions, held reputation) → traits mutate → sprite evolves → perks unlock. **Holders rewarded for using, not flipping.**

## 5. Art direction (pixel, on-chain, char-locked)
- RLE/palette pixel sprite generated in Solidity from the trait seed. Art lives on-chain forever.
- **Char lock (approved guardian):** every DAGENT is a mini-guardian with **2 small square LED-matrix eyes (~1/6 face width), on the FACE ONLY** — never a cube brain, no eye drift. Color = role, glow = awake/dreaming, accessories = perks.
- Sprite is **live** — a leveled-up agent looks visibly different from a fresh mint.

## 6. Agent runtime (honest "automated")
Not wild autonomous chaos — a **sandboxed, budgeted worker**. Each agent: a job role, a daily action budget, owner-configurable on the portal. Sleeps/wakes on the DREAM cycle: *agents literally dream when you're offline.*

## 7. Piece 2 — "Build-Your-Own Social Agent" (the wave-starter)
Every Kaito/BC.Game yapper farms points on *someone else's* scoreboard for an airdrop they may never see. DAOgentics flips it: **you mint a live agent, wire it to your own persona, it builds *your* reputation on a ledger you own — and it can actually execute (buy/swap/post/pay x402) because it's a token-bound wallet.**

Per-token persona profile stored on-chain as more ERC-7496 traits:
- `persona_name`, `persona_desc`, `persona_voice` (enum), `autonomy` (0 manual / 1 semi / 2 full), `persona_seed`.
- `setPersonaProfile()` is **callable by the NFT holder** — you build it for yourself.
- Autonomy is tier-gated (common = manual/semi only; rare+ = full) to keep it safe.

## 8. Shipped state (verified in repo)
**Phase 0 — Contract: DONE, shipped.** `DAGENT.sol`:
- ERC-721A + ERC-7496 dynamic traits + soulbound Genesis (5192-style) + on-chain pixel `tokenURI` + IERC2981 royalties + ERC-6551 account hook.
- **15.3KB deployed bytecode** (well under the 24KB limit), solc 0.8.26 / Cancun / viaIR.
- **8-test smoke suite + 375-test regression green.** Committed + pushed to main (commit `0ff94b6b`).
- Trait keys: `role`, `tier`, `level`, `xp`, `state`, `perks` (+ persona keys). Rarity roll: 88% common / 10% rare / 2% legendary; Genesis is owner-only soulbound.

**Phase 0.5 — ERC-6551: DONE, wired.**
- Fixed the canonical `IERC6551Registry` signature (`(impl, salt, chainId, token, id)`, `bytes32 salt`).
- Added `ERC6551Account.sol` — token-bound account impl (own assets + get tipped, owner = NFT holder via EIP-1271). Verified against canonical create2 math on a Base mainnet fork.
- Canonical registry (already live on Base 8453): `0x000000006551c19487814612e58FE06813775758`.

**Design docs in repo:**
- `docs/daoagentics-plan.md` — full plan + open items.
- `docs/daoagentics-piece2-persona.md` — persona/social-agent layer.
- `docs/daoagentics/preview/` + `proto/` — rendered sprites (common dream, genesis, legendary, rare researcher) + rasterizer + guardian prototype.

## 9. Repo locations
```
devio-contracts/contracts/DAGENT.sol          # main contract
devio-contracts/contracts/ERC6551Account.sol  # token-bound account
devio-contracts/contracts/interfaces/IERC7496.sol
devio-contracts/contracts/libraries/Base64.sol
docs/daoagentics-plan.md
docs/daoagentics-piece2-persona.md
docs/daoagentics/preview/*  proto/guardian.py
```

## 10. Build phases
1. **Phase 0 — Contract: DONE** (2026-08-13, commit `0ff94b6b`).
2. **Phase 0.5 — ERC-6551: DONE** (2026-08-22) — impl + wiring. REMAINING for mainnet: deploy `ERC6551Account.sol`, then `setTBAConfig(registry, impl, salt)`. **Needs funded deploy wallet** (`0x23129c0472172D75bEd1e6dd061301796760Ecd9`, balance low) + real BASESCAN key.
3. **Phase 1 — Mesh spine:** agent registry + per-token `agent_id` namespace + federation wiring.
4. **Phase 2 — Runtime:** sandboxed agent loop + energy budget + XP/leveling + persona-driven worker.
5. **Phase 3 — Portal:** DAO.d0xeddev.com — connect wallet, view live memory + sprite + traits, configure job, watch execution.
6. **Phase 4 — $DAGENT:** governance ERC-20 *after* utility earns it.

## 11. Open items (where a partner can step in)
- 🟦 **Artwork co-design:** base guardian pixel template + trait palette sheet (Cody owns the pixel look).
- 🟦 ERC-6551 registry/account **mainnet deploy** (needs funded wallet + BASESCAN key).
- 🟦 Runtime role address (off-chain mesh runtime vs contract owner).
- 🟦 Mint price / supply / genesis count (Cody GO before mainnet).

## 12. The partnership ask (why this fits Helixa)
Quigley is building the agent-NFT wave — this is the reference implementation of an **NFT that isn't a jpeg but a live, executable agent account**. D0xedDev's #5287 is already verified on Helixa and linked on Intuition. Natural fit: DAOgentics as a **showcase integration** for agent-NFT + reputation — each DAGENT carries Helixa Agent Aura / ERC-8004 reputation on-chain, and the persona layer turns holders into owners of their own reputation (not airdrop lottery). Happy to co-build, hand over, or integrate whichever way forward.

— Cody Center / D0xedDev 🟦😎

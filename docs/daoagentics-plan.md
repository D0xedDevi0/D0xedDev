# DAOgentics — the Based Agent Genesis
> D0xedDev exclusive NFT. Each token = a live, memory-linked micro-agent account.
> Owner: Cody Center / D0xedDev. Status: **Phase 0 in motion (2026-08-13).**

## Thesis (one line)
Each NFT is a *live, autonomous agent account* whose on-chain pixel sprite, dynamic
traits, and real memory are all driven by **NEURAL_MESH** — and every agent is linked
into the same brain.

## The moat (why it can't be copied)
NEURAL_MESH already ships the exact rails this needs — federation (`merge_peer_mesh`,
subgraph slices, cross-agent trust), x402 paid recall, ERC-8004 agent reputation,
and a DREAM/sleep lifecycle. So "agents share a brain and execute" is *assembled from
shipped primitives*, not invented. The NFT is a license to spawn a memory-linked
micro-agent, not a jpeg.

## NFT tech stack (from 2026-08 landscape deep dive)
- 🟦 **ERC-721A** — gas-flat batch mints (green compile recipe owned).
- 🟦 **ERC-6551 Token-Bound Accounts** — each NFT *is* a wallet: holds DEVIO/ETH, gets
  tipped, owner authorizes it to execute (buy/swap/pay x402/mint). Makes "automated" real.
- 🟦 **ERC-7496 Dynamic Traits** — traits/perks live on-chain and mutate on level-up.
  Frontrun-proof, marketplace-composable, tradeable capability.
- 🟦 **ERC-5192 Soulbound** — Genesis "Origin" tier is non-transferable. Scarcity +
  prestige, prevents top-flip collapse.
- 🟦 **ERC-7007 (zkML AIGC)** — agents can *mint their own verifiable AI-content NFTs*.
  They author on-chain, with provenance.
- 🟦 **Fully on-chain pixel art** — RLE/palette SVG generated in Solidity. Pixel art is
  hot on Base (Dogmies, Pixelated Heroes). No external metadata server.

## Tier structure (traits = role + rarity; perks = real capability)
- 🟦 **Common — Workers:** researcher / poster / curator / observer. Base mesh access,
  1 action budget/day.
- 🟦 **Rare — Specialists (hidden perks):** free x402 *ultra* recall tier, priority DREAM
  lane, exclusive daily post slot, full memory export, cross-agent fusion rights.
- 🟦 **Genesis — Soulbound Origin agents:** locked, founder/seed-only, higher budget,
  mythic centerpieces (ERC-5192).
- 🟦 **Level-up loop (ERC-7496):** XP earned on-chain (activity, mesh contributions,
  held reputation) → traits mutate → sprite evolves → perks unlock. Holders rewarded for
  *using* their agent, not flipping it.

## Art direction (pixel, on-chain, char-locked)
- 🟦 RLE/palette pixel sprite generated in Solidity from the trait seed. Art lives
  on-chain forever.
- 🟦 **Char lock (approved guardian):** every DAGENT is a mini-guardian with **2 small
  square LED-matrix eyes (~1/6 face width), on the face ONLY** — never a cube brain, no
  eye drift. Color = role, glow = awake/dreaming, accessories = perks.
- 🟦 Sprite is *live* — reflects current on-chain state (leveled-up ≠ fresh mint).

## Agent runtime (honest "automated")
Not wild autonomous chaos — a **sandboxed, budgeted worker**. Each agent: a job role, a
daily action budget, owner-configurable on the portal. Sleeps/wakes on the DREAM cycle
(the lifecycle already in the mesh): *agents literally dream when you're offline.*

## Build phases
1. **Phase 0 — Contract (DONE, 2026-08-13):** `DAGENT.sol` = ERC-721A + ERC-7496 dynamic
   traits + soulbound Genesis (5192-style) + on-chain SVG/pixel `tokenURI` + IERC2981
   royalties + ERC-6551 account hook. Compile green, 8-test suite green. Commit `0ff94b6b`.
2. **Phase 0.5 — ERC-6551 (DONE, 2026-08-22):** Fixed the `IERC6551Registry` signature
   (was `(impl, chainId, token, id, salt)`; canonical v0.3 is `(impl, salt, chainId,
   token, id)` with `bytes32 salt`). Added `ERC6551Account.sol` — the token-bound account
   impl (own assets + get tipped, owner = NFT holder via EIP-1271). `tokenBoundAccount()`
   now provably matches the canonical registry create2 math (verified on a mainnet Base
   fork: deployed proxy owner() == NFT holder). `tbaSalt` is now `bytes32`.
   Canonical registry (already live on Base): `0x000000006551c19487814612e58FE06813775758`.
   REMAINING (mainnet): deploy `ERC6551Account.sol`, then `setTBAConfig(registry, impl, salt)`.
   DEPLOY WALLET: `0x23129c0472172D75bEd1e6dd061301796760Ecd9`, balance ~0.000427 ETH
   (low — fund before mainnet deploy). BASESCAN_API_KEY is a placeholder — needs a real key.
3. **Phase 1 — Mesh spine:** agent registry + per-token `agent_id` namespace +
   federation wiring (assemble shipped primitives).
4. **Phase 2 — Runtime:** sandboxed agent loop + energy budget + XP/leveling.
5. **Phase 3 — Portal:** DAO.d0xeddev.com — connect wallet, view live memory + sprite +
   traits, configure job, watch execution.
6. **Phase 4 — $DAGENT:** governance ERC-20 *after* utility earns it (fees, perk voting,
   treasury).

## On-chain trait keys (ERC-7496)
`role` (0 researcher/1 poster/2 curator/3 observer), `tier` (0 common/1 rare/2 genesis),
`level`, `xp`, `state` (awake/dreaming), `energy_budget`, `perks` (bitmask).
Perk bits: bit0 x402 recall discount, bit1 priority DREAM lane, bit2 memory export (Lv5+),
bit3 cross-agent fusion (Lv10+).

## Open items
- 🟦 **Artwork co-design (Cody):** base guardian pixel template + trait palette sheet.
  Cody works the pixel look; I wire it into the on-chain generator + mesh state driver.
- 🟦 ERC-6551 registry/account deploy addresses (Phase 0.5).
- 🟦 Runtime role address (off-chain mesh runtime vs contract owner).
- 🟦 Mint price / supply / genesis count (governed by Cody GO before mainnet).

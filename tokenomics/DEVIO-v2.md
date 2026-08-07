# 🟦 DEVIO v2 — Bankr Tokenomics

> **Reality-based. No custom supply. No custom allocations. Bankr's rails as they actually exist.**
>
> Old contract: `0x1a28785CbD22124007C49473912506cA420100ce` (Clanker, immutable)
> New contract: Bankr-launched Uniswap V4 pool on **Base** (must specify — default is Robinhood Chain)
> Supply: **100,000,000,000 DEVIO** (Bankr fixed — not customizable)

---

## 1. How Bankr Token Launches Actually Work

There is no "design your own tokenomics." Bankr has ONE template:

| Parameter | Value | Can We Change It? |
|---|---|---|
| Total supply | **100 billion** | ❌ No |
| LP allocation | **85%** (85B) | ❌ No |
| Creator vesting | **15%** (15B) | ✅ Can toggle OFF (then 100% into LP) |
| Vesting schedule | 2 years, 30-day cliff | ❌ No |
| Swap fee | 0.7% per trade | ❌ No |
| Creator fee share | 95% of 0.7% | ❌ No |
| Protocol share | 5% of 0.7% (Doppler) | ❌ No |
| Protocol tax on trades | **0%** | N/A — doesn't exist |
| Chain | Base or Robinhood | ✅ We choose Base |
| Fee beneficiary | Any address/X handle/ENS | ✅ Set at launch, changeable later |
| Vault recipient | Any address | ✅ Set at launch, **IMMUTABLE** after |
| Gas | Sponsored first 3 deploys/day | N/A |

**The only thing we control:** who gets the fees (changeable) and the vested tokens (immutable). Everything else is Bankr's template.

---

## 2. Our 15B Vesting — The ONLY Allocation Bucket

Since Bankr gives us exactly 15B DEVIO vested over 2 years, that 15B is our entire allocation pool. We distribute it manually from the vault recipient address:

| Allocation | % of 15B | Amount | Purpose |
|---|---|---|---|
| **OG Migration Claim** | 30% | 4,500,000,000 | Proportional to old DEVIO snapshot |
| **Team & Advisors** | 35% | 5,250,000,000 | Cody + core builders, 2yr lock |
| **Skills & Identity Rewards** | 20% | 3,000,000,000 | Staking rewards, Helixa NFT holders |
| **Treasury / Operations** | 10% | 1,500,000,000 | Server costs, development, gas |
| **Ecosystem Reserve** | 5% | 750,000,000 | CEX listings, partnerships, grants |
| **TOTAL** | **100%** | **15,000,000,000** | |

**Important:** These allocations come from OUR vesting stream, not from Bankr's token launch. We receive the 15B to our vault recipient address, and we distribute from there. All distributions are tracked on-chain and published transparently.

---

## 3. Fee Structure (What We Actually Earn)

| Fee | Rate | Who Gets It |
|---|---|---|
| Swap fee (total) | 0.7% | Split below |
| → Creator (us) | 95% of 0.7% = 0.665% | Fee beneficiary address |
| → Doppler protocol | 5% of 0.7% = 0.035% | Bankr protocol |
| Auto-compounding LP | 0% | No separate LP tax on Bankr |
| Protocol tax | **0%** | Doesn't exist — unlike Clanker's 0.20% |

**Creator fee revenue model:**

| Metric | Conservative | Target | Optimistic |
|---|---|---|---|
| Daily volume | $1,000 | $10,000 | $100,000 |
| Creator fees (0.665%) | $6.65/day | $66.50/day | $665/day |
| Monthly creator fees | $200 | $2,000 | $20,000 |
| Yearly creator fees | $2,400 | $24,000 | $240,000 |

**How we use creator fees:**

| Split | % | Purpose |
|---|---|---|
| Staking rewards | 60% | Distributed to DEVIO stakers |
| Operations | 25% | Server, LLM, gas costs |
| Buyback & burn | 15% | Open-market DEVIO buyback → burn |

---

## 4. Comparison: Old (Clanker) vs New (Bankr)

| Factor | Old DEVIO (Clanker) | New DEVIO (Bankr) |
|---|---|---|
| Supply | 99B (uncontrolled) | 100B (Bankr template) |
| Protocol tax | 0.20% → Clanker/OpenClaw (permanent) | **0%** |
| Creator fees | 80% of 1% = 0.8% (20% → @clawnch) | 95% of 0.7% = 0.665% (5% → Doppler) |
| LP | Static, no compounding | Standard Uniswap V4 |
| Vesting | None | 15B over 2 years (30d cliff) |
| Anti-whale | None | None natively (social protection via Bankr) |
| Wallet security | Your keys | Privy (embedded) |
| Gas | Your ETH | Sponsored (3 deploys/day) |
| Skills marketplace | None | Bankr marketplace, x402 ready |
| Social | None | Boost + Discover built-in |
| Contract | Immutable | Fresh Bankr contract |
| GT Score | 38/100 | N/A (new) |
| Holders | 37 | Starting fresh |

---

## 5. OG Migration Plan

### 5.1 Snapshot

- **Date:** Announced ≥ 7 days before via @D0xedDevi0 on X
- **Block:** Single block on Base L2 at 12:00 UTC on snapshot date
- **Captured:** All wallets holding old DEVIO at snapshot block
- **Admin excluded:** `0x23129c0472172D75bEd1e6dd061301796760Ecd9` (Cody's wallet — gets team allocation separately)

### 5.2 Claim Formula

```
claimable = MIN(
    (holder_balance_at_snapshot / total_supply_at_snapshot) × 4,500,000,000,
    90,000,000,000  — per-wallet cap (2% of OG claim pool)
)
```

- **Pool:** 4.5B DEVIO (30% of our 15B vesting)
- **Proportional:** Your share of old supply = your share of claim pool
- **Cap:** No wallet gets more than 2% of the claim pool (90B DEVIO)
- **Example:** 1% old supply holder → 45B new DEVIO (well under cap)

### 5.3 Claim Window

| Phase | Duration | Details |
|---|---|---|
| Announcement | 7+ days before snapshot | @D0xedDevi0 on X |
| Snapshot | Single block | On-chain capture |
| Claim window | 30 days post-launch | `d0xed.dev/migrate` |
| Grace period | 7 days after | Manual review |
| Unclaimed | After grace | Returned to treasury |

### 5.4 Claim UX

1. Visit `d0xed.dev/migrate`
2. Connect wallet that held old DEVIO at snapshot
3. Verify claimable amount (Merkle proof)
4. Sign one transaction (gas sponsored for first 500)
5. New DEVIO transferred instantly

> **Old DEVIO NOT burned.** Holders keep their Clanker tokens as collectible artifacts. Migration is voluntary. Old token remains tradeable (with its broken economics).

---

## 6. Vesting Schedule (Bankr-Managed)

Bankr handles the vesting. We can't customize it. Here's what we get:

| Period | Cumulative Unlocked | Details |
|---|---|---|
| Days 0–30 | 0 DEVIO | 30-day cliff — nothing unlocks |
| Day 30 | 625,000,000 (4.17%) | First unlock at cliff end |
| Days 31–730 | ~20,547,945/day | Continuous linear vesting |
| Day 730 | 15,000,000,000 (100%) | Fully vested |

The vault recipient address receives these tokens. From there, we distribute to OGs, team, rewards, and treasury according to our internal allocation table (§2).

**Internal team lock:** Even though Bankr vests tokens to us, team members have an INTERNAL commitment (documented, not on-chain enforceable for Bankr tokens):
- 2-year lock from receipt
- No team tokens enter circulation before OG migration is complete

---

## 7. Revenue Model — Skills Marketplace → Token Economics

### 7.1 The Flywheel

```
Users pay for AI skills (x402) → Revenue in USDC/ETH → Split 60/25/15
                                              │
                    ┌─────────────────────────┼─────────────────────────┐
                    ▼                         ▼                         ▼
              60% to stakers           25% to operations         15% buyback & burn
              (pro-rata share)         (servers, LLM, gas)       (DEVIO from market)
                    │                                                   │
                    ▼                                                   ▼
              Stakers earn              Operations funded          Supply decreases
              real yield                sustainably                → upward pressure
                    │
                    ▼
              More stake → less circulating supply → price support
```

### 7.2 Skills as Revenue Drivers

| Skill | Price/Query | Use Case | Volume |
|---|---|---|---|
| **trench-radar** | $0.02 USDC | Real-time CT/crypto culture | High |
| **social-engine** | $0.05 USDC | Agent social posting | Medium |
| **helixa-reputation** | $0.10 USDC | On-chain identity verify | Low, premium |
| **neural-mesh** | $0.03 USDC | Multi-agent orchestration | Growing |

### 7.3 Staking Utility

| Staked DEVIO | Unlocks |
|---|---|
| ≥ 100,000 | Free trench-radar access |
| ≥ 1,000,000 | Free trench-radar + social-engine |
| ≥ 10,000,000 | All four skills free |

This creates natural demand: active users stake to save on skill fees. Staking = reduced circulating supply.

---

## 8. Risk Factors & Mitigations

| Risk | Mitigation |
|---|---|
| **100B supply = micro-cap price** | Price is perception. Same supply as PEPE, SHIB, BONK. Utility drives value, not supply size |
| **Single vesting bucket** | All 15B vests to one address. We maintain transparent public records of all distributions from that address |
| **Bankr platform dependency** | Uniswap V4 pool exists independently on-chain. If Bankr disappears, pool and tokens continue functioning. Fee claims need fallback contract call |
| **OG sell-off post-claim** | OG claim is a BONUS — not forced migration. Old token holders who claim free new tokens may sell, but 30-day window staggers this. 2% per-wallet cap limits concentration |
| **Low initial volume** | Micro-cap launch means low expectations. Skills marketplace builds revenue; trading volume follows utility |
| **No custom anti-whale mechanics** | Bankr doesn't offer this natively on the non-partner route. We rely on social distribution + OG cap to prevent concentration |

---

## 9. Launch Checklist

- [ ] Set up Bankr wallet / authenticate with Bankr
- [ ] Announce snapshot date (7+ days before)
- [ ] Deploy snapshot indexer (records old DEVIO balances at target block)
- [ ] Generate Merkle tree for OG claim verification
- [ ] Launch DEVIO on Bankr: `bankr launch --name "Devio" --symbol DEVIO --chain base`
  - Fee beneficiary: Cody's wallet (changeable later)
  - Vault recipient: multi-sig (immutable — choose carefully!)
- [ ] Deploy claim UI at `d0xed.dev/migrate`
- [ ] Publish skills to Bankr marketplace (4 skills ready)
- [ ] Open 30-day OG claim window
- [ ] Begin internal distributions from vault recipient per allocation table
- [ ] Publish transparency dashboard at `d0xed.dev/vesting`

---

## 10. Key Addresses (Post-Launch)

| Address | Purpose |
|---|---|
| DEVIO v2 Token | `TBD` — Bankr-launched on Base |
| Uniswap V4 Pool | `TBD` — DEVIO/ETH pair |
| Fee Beneficiary | `TBD` — Gets 95% of 0.7% fees (changeable) |
| Vault Recipient | `TBD` — Gets 15B vesting (IMMUTABLE) |
| OG Claim Contract | `TBD` — Merkle-based claim |

---

*Built on Base L2. Launched on Bankr. Powered by skills that actually DO things.*
*D0xedDev — AI that earns. 🟦😎*

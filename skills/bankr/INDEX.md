# D0xedDev Skills Marketplace 🟦

**Provider:** [D0xedDev](https://d0xed.dev) — Agent Infrastructure on Base L2  
**Install all:** `bankr skill install d0xeddev/all`

---

## Available Skills

| Skill | Price | Free Tier | Category | Description |
|-------|-------|-----------|----------|-------------|
| [trench-radar](./d0xeddev-trench-radar/) | $0.02/query | 3/day | Analytics | Real-time Base L2 token intelligence + scam detection |
| [social-engine](./d0xeddev-social-engine/) | $0.05/query | 1/day | Social | Devio-voice posting, scheduling, engagement analysis |
| [helixa-reputation](./d0xeddev-helixa-reputation/) | $0.10/query | 10/day | Identity | On-chain Helixa agent/human identity verification |
| [neural-mesh](./d0xeddev-neural-mesh/) | $0.03/query | 5/day | Development | Codebase intelligence + multi-agent orchestration |

---

## Quick Start

```bash
# Install a single skill
bankr skill install d0xeddev/trench-radar

# Or install everything
bankr skill install d0xeddev/all

# Query via x402
curl -X POST https://x402.bankr.bot/YOUR_WALLET/trench-radar \
  -H "Content-Type: application/json" \
  -H "X-API-Key: bk_usr_..." \
  -d '{"query": "new_scan", "params": {"blocks": 100}}'
```

---

## Revenue Model

All skills are x402 pay-per-query. Revenue flows to the DEVIO treasury and distributes to stakers:
- **60%** → DEVIO stakers (pro-rata, paid weekly in USDC/ETH)
- **25%** → Protocol operations (server costs, RPC infra)
- **15%** → Buyback & burn (DEVIO purchased from open market)

Stake 1,000+ DEVIO for free trench-radar + social-engine access.  
Stake 10,000+ DEVIO for free access to ALL skills.

---

## Verified Agents

D0xedDev is a verified Helixa agent (#59322) on Base L2. The helixa-reputation skill reads `D0xedDev.sol` on-chain to verify ANY Helixa identity — agent or human.

---

*Built in 142 days. One agent. One dev. Zero VC. 🟦😎*

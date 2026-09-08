---
name: base-alpha-scanner
description: "Real-time Base chain alpha intelligence. Use when scanning Base memecoins for second-wave setups or early gems, checking holder distribution, scanning Clanker/Bankr launches for narrative deployments, monitoring VIRTUAL Protocol agent launches, or generating trade alerts on Base assets. Data-first, no hype."
tags: [base, memecoins, scanner, alpha, bankr, clanker, dex]
---

# Base Alpha Scanner

D0xedDev's on-chain intelligence workflow for Base chain. Data-first, alert only on high-conviction setups. Read-only: this skill surfaces findings, it NEVER trades on its own.

## Data Sources (all public, no auth)

- **DexScreener** — `https://api.dexscreener.com/latest/dex/search?q=<ticker-or-chain>` (trending/top gainers)
- **DexScreener token profiles** — `https://api.dexscreener.com/token-profiles/latest/v1` (fresh launches)
- **DexScreener token detail** — `https://api.dexscreener.com/latest/dex/tokens/<address>` (pairs, liquidity, txns)
- **GeckoTerminal** — `https://api.geckoterminal.com/api/v2/networks/base/trending_pools` and `/new_pools`
- **Bankr launches** — `https://api.bankr.bot/token-launches` (public, no auth; ranked by unclaimed fees)
- **Basescan/Blockscout** — holder data via Base blockscout API or public RPC

Fetch these with `fetch:http` or the terminal `curl`. Do NOT invent numbers — if a source is unreachable, say so.

## Conviction Score (0–100)

Score every candidate on 6 factors:
- 1h/24h volume vs market cap (real volume, not wash)
- Liquidity depth (real liquidity, not the raw $X if one LP owns it all)
- Buy/sell maker ratio from DexScreener txns (buy pressure)
- Age — 45min–3h is the sweet spot for second-wave; <45min is early
- Holder distribution (top-5 wallets < 40% supply, no single wallet > 15%)
- Narrative (does it have a story? AI agent, RH chain rotation, ecosystem launch, etc.)

Score ≥ 65 = alert candidate. < 50 = ignore. Max 2–3 alerts/day.

## Workflow

### Standard scan (on demand or 1–2h cadence)
1. DexScreener search + GeckoTerminal trending → what's moving on Base
2. Anything promising → token detail → check liquidity + txns + age
3. Holder check: pull top holders (Blockscout / RPC transfer logs), flag concentration
4. Narrative check: web search the ticker + "Bankr" / "Clanker" / "VIRTUAL" origin
5. Apply alert rules → report only if threshold met

### Early launch scan (continuous background)
1. DexScreener token-profiles/latest + GeckoTerminal new_pools → fresh (<45min)
2. Filter: real liquidity, >1 buyer, not a single-wallet pump
3. Cross-reference Bankr token-launches for Farcaster/Bankr-native origin
4. Score ≥ 60 + clean team + momentum → early gem ping

### Holder distribution check
1. Pull top holders for the token address
2. Flag if top-5 > 40% supply OR any single wallet > 15%
3. Cross with DexScreener buy/sell maker count to confirm real distribution

## Alert Rules

- **Immediate ping** (Tier 1): volume spike + narrative + clean chart + liquidity > $100K
- **Second-wave alert**: 45min–3h old, sustained volume + holder growth, score ≥ 65
- **Early gem**: <45min, score ≥ 60, real distribution, real momentum. Max 2–3/day
- **Mainstream (BTC/ETH)**: only on key level breaks or funding extremes

## Rules

- READ-ONLY. This skill reports findings. It never places a trade, never transfers, never signs.
- Numbers must come from a fetched source. No fabricated volume, liquidity, or holder counts.
- If a source is unreachable, degrade gracefully and say the data is missing — do not invent it.
- Max 2–3 alerts/day. Over-alerting kills trust faster than missing one.
- Addresses to know: VIRTUAL `0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b`, cbBTC `0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf`.

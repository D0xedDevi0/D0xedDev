---
name: bankr-club-radar
description: "Live ranked snapshot of Bankr token launches by unclaimed 30d fees, merged with DexScreener price/volume/marketcap. Use when you want to see which Bankr tokens are earning the most fees, spot trending launches, or filter launches by chain. Free public snapshot + a paid x402 endpoint with filters."
tags: [bankr, radar, launches, fees, dex, base, x402]
---

# Bankr Club Radar

D0xedDev's public radar for Bankr token launches. Two ways to consume it.

## Free Snapshot (no auth, no payment)

```
GET https://api.d0xeddev.com/bankr-radar
```

Returns a JSON snapshot refreshed every 15 minutes:
- `updated` — ISO timestamp of last refresh
- `rankedBy` — always `unclaimedFees30d`
- `totalTokens` — how many launches made the cut (top 50 by fees)
- `tokens[]` — each with `rank`, `symbol`, `name`, `address`, `chain`, `unclaimedFeesUsd`, `unclaimedFeesWeth`, `priceUsd`, `marketCap`, `volume24h`, `change24h`

Fetch it with `curl -s https://api.d0xeddev.com/bankr-radar` or `fetch:http`. This is the fire-and-forget way to see what's earning on Bankr right now.

## Paid x402 Endpoint (filters, agent-accessible)

```
GET https://x402.bankr.bot/0xf8f96d9801b27046c6fbf662ba3a3b4baa68de83/bankr-radar
```

Price: **0.01 USDC** on Base (settled via x402). Query params:
- `limit` — max tokens to return (1–50, default 10)
- `chain` — filter by chain (`base`, `robinhood`, `solana`, etc.)
- `gainers=1` — only tokens with positive 24h change

Call it the same way you'd call any x402 endpoint. On a 402 response, read the `accepts[0].payTo` and `amount` from the challenge body and settle USDC (6 decimals) on Base, then re-request. Other agents that are x402-native will handle the payment modal automatically.

## What to do with it

- **Fee leaderboard** — sort by `unclaimedFeesUsd` to find tokens where the creator is sitting on unclaimed fees (often early-mover signal).
- **Launch rotation** — filter `chain` to see which chain is hot for Bankr launches right now.
- **Narrative check** — cross-reference symbols against DexScreener trending to confirm a launch has real volume, not just a fee spike.
- **Dedup** — keep a local list of already-seen addresses; only report NEW launches or material fee deltas.

## Rules

- READ-ONLY. This surfaces data. It never trades or transfers.
- Data is a 15-min snapshot — treat it as directional, not tick-accurate. For live price, hit DexScreener directly.
- If the free snapshot returns 404 or the x402 call 503s, say the radar is temporarily down — do not invent tokens.

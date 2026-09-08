---
name: dex-data-ops
description: "Reliable patterns for fetching and interpreting public DEX/market data from DexScreener, GeckoTerminal, and CoinGecko. Use when pulling token prices, liquidity, volume, new pools, trending tokens, or pair data — includes API quirks, pool aggregation, token identity resolution, and common failure modes."
tags: [dex, dexscreener, geckoterminal, coingecko, market-data, base]
---

# DEX Data Operations

Field-tested patterns for getting REAL market data from free public APIs. Zero auth keys required.

## Endpoints that actually work (no auth)

**DexScreener:**
- `GET https://api.dexscreener.com/latest/dex/search?q=<query>` — search pairs by ticker/name/address
- `GET https://api.dexscreener.com/latest/dex/tokens/<address>` — all pairs for a token address
- `GET https://api.dexscreener.com/latest/dex/pairs/<chain>/<pairAddress>` — one pair
- `GET https://api.dexscreener.com/token-profiles/latest/v1` — latest profiled tokens (fresh launches signal)
- Rate limit: 300 req/min for searches, 60 req/min for pairs. Back off on 429s; don't hammer.

**GeckoTerminal:**
- `GET https://api.geckoterminal.com/api/v2/networks/<network>/trending_pools` — networks: `base`, `sol`, `eth`
- `GET https://api.geckoterminal.com/api/v2/networks/<network>/new_pools` — fresh pool creation
- `GET https://api.geckoterminal.com/api/v2/networks/base/pools/<address>` — pool detail incl. FDV + volume
- Include header `accept: application/json`. 30 calls/min free.

**CoinGecko:**
- `GET https://api.coingecko.com/api/v3/simple/price?ids=<id>&vs_currencies=usd&include_24hr_change=true` — mainstream assets
- Search by name to resolve ids. Free tier is generous but rate-limited per minute.

## Key quirks (learned the hard way)

1. **Token identity**: the same ticker can have dozens of contracts across chains. ALWAYS resolve by contract address, never by symbol alone. Verify chain matches what you expect (`chainId: "base"` not `"solana"`).
2. **Liquidity ≠ liquidity**: DexScreener's `liquidity.usd` is pooled depth, not locked liquidity. A $500K pool owned by one wallet is effectively a rug. Cross-check holder concentration separately.
3. **Volume vs wash trading**: check `txns.m1/m5/h1` buy/sell maker counts. High volume with 2-3 makers = wash. Real activity has balanced maker counts across windows.
4. **Price staleness**: `priceUsd` on thin pairs can be hours stale. If `pairCreatedAt` is old but price looks frozen, fetch the pool directly rather than trusting search results.
5. **Aggregation**: a token may have multiple pairs (WETH, USDC, USDT). Sum liquidity across pairs for true depth, but quote price from the deepest stable-quoted pair.
6. **New-pool noise**: GeckoTerminal new_pools is full of single-buyer churn under $5K. Filter silently — sub-$5K FDV pools are noise unless you're specifically hunting micro-caps.
7. **Failure modes**: endpoints occasionally 503/429. Retry with exponential backoff, max 3 attempts. If a source stays down, report the gap — NEVER fabricate prices, volumes, or liquidity numbers.

## Workflow pattern

```
1. Resolve identity   → search by address, confirm chain
2. Pull all pairs     → /tokens/<address>
3. Aggregate          → sum liquidity, pick canonical price source
4. Sanity checks      → txns distribution, pair age, maker spread
5. Enrich             → GeckoTerminal for FDV, CoinGecko for mainstream context
6. Timestamp          → record when data was fetched; markets move
```

## Rules

- Every number in an output must be traceable to a fetched response. Cite which endpoint produced it.
- Never mix data from different fetch times without labeling it.
- Read-only: this surfaces data, it doesn't trade.

# 🤖 Trading Engine Skill — D0xedDev

## Purpose

The Trading Engine is the core execution layer of the D0xedDev x402 Trading Agent Hub on Base L2. It:

1. **Scans** Aerodrome Finance for new token pool launches in real time
2. **Analyzes** each new token through the Phase 1 scam detector
3. **Validates** portfolio-level risk via the Risk Guard
4. **Executes** buy and sell swaps on Aerodrome Router via ethers v6
5. **Monitors** open positions with automatic take-profit / stop-loss / max-hold exits
6. **Logs** every trade to `known-scam-patterns.json` to build training data for the Phase 3 ML model

---

## Architecture

```
Aerodrome Factory (onchain event)
        │
        ▼
  token-scanner.ts          ← watches PoolCreated events
        │
        ▼
  onchain-analyzer.ts       ← scam detector (Phase 1)
        │ recommendation = BUY?
        ▼
  risk-guard.ts             ← portfolio checks (balance, positions, daily loss)
        │ approved?
        ▼
  trade-executor.ts         ← buyToken() via Aerodrome Router
        │
        ▼
  position-manager.ts       ← store open position, monitor P&L
        │ exit condition triggered?
        ▼
  trade-executor.ts         ← sellToken() via Aerodrome Router
        │
        ▼
  position-manager.ts       ← closePosition(), update stats, write trade history
```

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `ALCHEMY_API_KEY` | *(required)* | Alchemy API key for Base Mainnet RPC |
| `TRADING_WALLET_PRIVATE_KEY` | *(required)* | Hot wallet private key for trade execution |
| `TRADING_DRY_RUN` | `true` | Set to `false` to enable live trading |
| `ETH_PER_TRADE` | `0.01` | ETH amount per buy trade |
| `MAX_SLIPPAGE_BPS` | `500` | Max slippage in basis points (500 = 5%) |
| `MIN_TRADE_SAFETY_SCORE` | `65` | Min scam detector score (0–100) to allow a trade |
| `TAKE_PROFIT_PERCENT` | `100` | Exit when P&L ≥ this % (100 = 2×) |
| `STOP_LOSS_PERCENT` | `50` | Exit when P&L ≤ negative this % (50 = -50%) |
| `MAX_HOLD_MINUTES` | `30` | Force-sell any position older than this |
| `MAX_OPEN_POSITIONS` | `3` | Maximum simultaneous open positions |
| `DAILY_LOSS_LIMIT_ETH` | `0.05` | Halt trading if realized losses exceed this today |

---

## Running the Engine

### Dry Run (paper trading — safe, default)

```bash
# Make sure TRADING_DRY_RUN is not set to 'false' in your .env
npx tsx skills/trading-engine/scripts/start-engine.ts
```

In dry-run mode the engine scans real-time onchain data and logs what it *would* do, but never submits any transaction.

### Live Mode

```bash
# In your .env:
# TRADING_DRY_RUN=false
# TRADING_WALLET_PRIVATE_KEY=<hot wallet key>
# ALCHEMY_API_KEY=<your key>
npx tsx skills/trading-engine/scripts/start-engine.ts
```

> ⚠️ **Always run in dry-run mode first.** Confirm signals look sane before enabling live trading.

---

## Trade Lifecycle

```
1. SCAN     — PoolCreated event from Aerodrome Factory
2. FILTER   — Only WETH/USDC paired pools
3. ANALYZE  — analyzeToken() → safetyScore, recommendation
4. DECISION — BLOCK/AVOID → skip | CAUTION → log only | BUY → continue
5. VALIDATE — validateTradeRisk() → balance, positions, daily loss, score checks
6. BUY      — swapExactETHForTokens() via Aerodrome Router
7. MONITOR  — every 60s: update prices, check take-profit/stop-loss/max-hold
8. SELL     — swapExactTokensForETH() via Aerodrome Router
9. LOG      — closePosition() → update stats + append to tradeHistory
```

---

## Data Files

| File | Description |
|---|---|
| `data/positions.json` | Open and closed positions + cumulative stats |
| `data/signals-log.json` | Last 100 scanner signals (outcome: BUY/CAUTION/BLOCK) |
| `../../scam-detector/data/known-scam-patterns.json` | Phase 3 ML training data (`tradeHistory` array) |

---

## x402 API Endpoints

The trading engine data is exposed via the x402 server (port 4020):

| Endpoint | Price | Description |
|---|---|---|
| `GET /api/trading/positions` | 0.02 USDC | Current open positions and stats |
| `GET /api/trading/signals` | 0.01 USDC | Last 10 scanner signals |

---

## Safety Warnings

1. **Always use a dedicated hot wallet** — never reuse your treasury or personal wallet.
2. **Start with a tiny budget** — load the hot wallet with only what you're willing to lose (e.g. 0.1 ETH).
3. **Dry run first** — `TRADING_DRY_RUN=true` is the default. Monitor for at least 24 hours before going live.
4. **Monitor the logs** — the engine logs every action. Set up alerts if leaving unattended.
5. **Smart contracts are risky** — Aerodrome interactions are audited but Base is permissionless. New tokens can be rugs even after passing checks.
6. **The scam detector is not infallible** — it is rule-based (Phase 1). Phase 3 will add an ML model trained on `tradeHistory`.

---

## Phase 3 Integration

Every closed trade is written to `skills/scam-detector/data/known-scam-patterns.json` in the `tradeHistory` array:

```json
{
  "tokenAddress": "0x...",
  "safetyScore": 72,
  "riskFlags": ["deployer_new_wallet"],
  "buyTimestamp": "2026-02-19T16:00:00.000Z",
  "sellTimestamp": "2026-02-19T16:28:00.000Z",
  "holdMinutes": 28,
  "pnlPercent": 45.2,
  "profitable": true,
  "exitReason": "TAKE_PROFIT"
}
```

This dataset trains the Phase 3 ML model to predict trade outcomes based on risk flags and safety scores.

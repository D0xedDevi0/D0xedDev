# Trading Live Readiness Gates

This repo must pass a non-mutating live-readiness rehearsal before any trading engine live-fire run.

## Purpose

The trading engine can now rehearse in paper mode without a signer secret. Live mode remains possible only after explicit operator gates are satisfied.

This document describes the required gates. It intentionally does **not** contain credential values.

## Required command gates

Run from the repo root:

```bash
npm run test:trading-engine-dry-run
npm run test:trading-live-readiness
npm run trading:live:readiness
```

To include the redacted report in strict VPS env validation during final live-fire prep:

```bash
TRADING_READINESS_REQUIRED=true ./scripts/env-check.sh
```

The readiness command prints a JSON report. It must never echo signer material; signer status appears only as `configured:redacted` or `missing`. Use the regular env check for deploy hygiene, but treat live trading as blocked unless the redacted readiness report returns `overallReady=true`.

## Environment gates

Live readiness requires:

- `TRADING_DRY_RUN=false`
- `TRADING_KILL_SWITCH=true` until the final release step
- `TRADING_LIVE_APPROVAL=CODY+SCOTT APPROVE LIVE TRADING`
- `TRADING_WALLET_PRIVATE_KEY` present in the host runtime environment only
- `TRADING_WALLET_ADDRESS` set to the expected trading wallet address
- `X402_PAYMENT_ADDRESS` set to the x402 payment/treasury address
- `ADMIN_WALLET` set to the admin wallet address
- `BASE_RPC_URL` or `ALCHEMY_API_KEY` configured
- `X402_NETWORK=mainnet`

## Wallet isolation gate

The readiness report must prove these three wallets are present and unique:

- trading wallet
- x402 payment wallet
- admin wallet

If any two match, `canSubmitLiveTransactions` must be false.

## Launch risk bounds

Initial launch bounds are deliberately small:

- `ETH_PER_TRADE <= 0.01`
- `MAX_DAILY_LOSS_ETH <= 0.05`
- `MAX_OPEN_POSITIONS <= 3`
- `MIN_TRADE_SAFETY_SCORE >= 80`

Unsafe or missing values block readiness.

## Final live-fire release

The readiness script is non-mutating. It does not deploy contracts, send transactions, call `sendTransaction`, or write on-chain.

Only after the JSON report is reviewed and Cody + Scott approve the exact scope may the operator flip:

```bash
TRADING_KILL_SWITCH=false
```

Then run a bounded live canary with the smallest configured caps and monitor:

- process logs
- wallet balance
- open positions
- x402 receipts
- kill-switch state

If anything drifts, restore:

```bash
TRADING_KILL_SWITCH=true
```

## Credential handling

The live signer is sourced from the Hostinger VPS runtime environment when needed. Do not commit it, print it, copy it into docs, or store it in repo/runtime JSON.

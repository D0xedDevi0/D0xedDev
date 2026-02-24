# Dual-Token Payment Integration Guide

This document describes the **Phase 9.2** dual-token payment layer that allows users to pay for premium API access using either **USDC** or **$DEVIO**.

---

## Overview

| Payment token | Mechanism | Gas required |
|---|---|---|
| USDC | x402 EIP-712 signed authorization (existing) | ❌ No |
| $DEVIO | On-chain ERC20 transfer + server verification | ✅ Yes |

---

## Pricing Formula

```
IF user chooses $DEVIO:
  devio_price = current price from Uniswap V3 pool (updated hourly)
  devio_amount = usdc_price / devio_price

  Example:
    Endpoint costs 0.02 USDC
    $DEVIO trades at $0.0004
    User pays: 0.02 / 0.0004 = 50 $DEVIO

IF user chooses USDC:
  Same as before (backward compatible via x402 paymentMiddleware)
```

---

## New Endpoints

### `GET /api/pricing/:endpoint`

Returns current USDC and $DEVIO prices for a given endpoint.

**Example request:**
```
GET /api/pricing/api/trading/positions
```

**Example response:**
```json
{
  "status": "success",
  "data": {
    "endpoint": "/api/trading/positions",
    "description": "Full trading positions with P&L",
    "pricing": {
      "usdc":  { "amount": 0.02,  "symbol": "USDC" },
      "devio": { "amount": 50,    "symbol": "DEVIO", "price": "$0.000400" }
    }
  }
}
```

---

### `POST /api/pay`

Verifies an on-chain USDC or $DEVIO transfer and issues a 60-minute access proof.

**Request body:**
```json
{
  "endpoint":    "/api/trading/positions",
  "token":       "DEVIO",
  "txHash":      "0xabc…",
  "fromAddress": "0xYourWallet"
}
```

**Success response:**
```json
{
  "status":    "success",
  "proof":     "<base64-encoded proof>",
  "expiresIn": 3600,
  "message":   "Payment verified! Access /api/trading/positions for 60 minutes."
}
```

**Error responses:**
- `400` — missing fields or unknown endpoint
- `402` — payment verification failed (wrong amount, wrong recipient, tx not found)
- `500` — internal server error

---

## Environment Variables

Add these to your `.env` (see `.env.example` for full reference):

```bash
# Phase 9.1 — $DEVIO token contract (server-side)
DEVIO_TOKEN_ADDRESS=0x...

# Phase 9.2 — Uniswap V3 pool for live DEVIO/USDC pricing
UNISWAP_V3_POOL_ADDRESS=0x...

# Exposed to Next.js frontend
NEXT_PUBLIC_DEVIO_TOKEN_ADDRESS=0x...
NEXT_PUBLIC_X402_PAYMENT_ADDRESS=0x...
```

---

## Server-Side Modules

### `devio-x402-server/lib/token-pricing.js`

Provides the pricing oracle:

| Export | Description |
|---|---|
| `getDEVIOPrice()` | Returns current $DEVIO price in USD. Tries Uniswap V3 pool first, then CoinGecko API, then falls back to `$0.0004`. Price is cached for 1 hour. |
| `calculateDEVIOAmount(usdcAmount)` | Converts a USDC amount to $DEVIO using the current price. |
| `getPriceDisplay(usdcAmount)` | Returns a human-readable price string, e.g. `"0.02 USDC or 50 $DEVIO (@ $0.000400)"`. |

### `devio-x402-server/lib/token-payment.js`

Provides on-chain transfer verification:

| Export | Description |
|---|---|
| `verifyTokenTransfer(tokenAddress, decimals, from, to, amount, txHash)` | Generic ERC20 transfer verifier. Fetches the transaction receipt and validates the Transfer log. |
| `verifyUSDCTransfer(from, to, amount, txHash)` | Verifies a USDC transfer (6 decimals). |
| `verifyDEVIOTransfer(from, to, amount, txHash)` | Verifies a $DEVIO transfer (18 decimals). |

---

## Frontend Module

### `app/lib/dual-token-payment.ts`

| Export | Description |
|---|---|
| `fetchEndpointPricing(endpoint)` | Fetches USDC + DEVIO pricing from `/api/pricing/:endpoint`. |
| `initiateDualTokenPayment({ endpoint, token })` | Approves + transfers tokens on-chain, then calls `/api/pay` to receive a proof. |

---

## Frontend UI

The `PaymentModal` component now shows a **USDC / $DEVIO** tab selector when `NEXT_PUBLIC_DEVIO_TOKEN_ADDRESS` is configured.

- **USDC tab**: uses the existing gas-free x402 EIP-712 signed authorization.
- **$DEVIO tab**: uses an on-chain ERC20 transfer (requires gas). Shows the current $DEVIO amount from the pricing oracle.

---

## Backward Compatibility

The existing x402 `paymentMiddleware` and all USDC payment flows are **unchanged**. The new dual-token layer is purely additive:

- All existing USDC integrations continue to work without any changes.
- If `NEXT_PUBLIC_DEVIO_TOKEN_ADDRESS` is not set, the PaymentModal shows only the USDC option.
- If `UNISWAP_V3_POOL_ADDRESS` is not set, the pricing oracle uses the CoinGecko fallback.

---

## Testing on Base Sepolia

1. Deploy a mock ERC20 token on Base Sepolia as your test $DEVIO.
2. Set `DEVIO_TOKEN_ADDRESS` and `NEXT_PUBLIC_DEVIO_TOKEN_ADDRESS` to the test token address.
3. Set `X402_NETWORK=testnet` in your `.env`.
4. Use `/api/pricing/api/trading/positions` to confirm pricing returns.
5. Transfer test tokens to the treasury and call `/api/pay` with the tx hash.

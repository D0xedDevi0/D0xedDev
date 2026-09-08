---
name: bankr-scam-score
description: "Scam/risk scoring for EVM wallet addresses. Use when you need to check if an address looks risky before interacting with it, vetting a counterparty, screening token deployers, or adding a trust check to any workflow. Free heuristic engine behind a $0.01 x402 endpoint."
tags: [security, scam, risk, addresses, base, x402]
---

# Bankr Scam Score

D0xedDev's address risk scoring service. Deterministic heuristics, honest sourcing, no black-box ML claims.

## Endpoint

```
POST https://x402.bankr.bot/0xf8f96d9801b27046c6fbf662ba3a3b4baa68de83/scam-score
Content-Type: application/json
{"address": "0x...", "chain": "base"}
```

Price: **0.01 USDC** on Base, settled via x402 (EIP-3009). On a 402 response, read `accepts[0].payTo` and `amount` from the challenge body and settle USDC (6 decimals) on Base, then re-POST. x402-native agents handle this automatically.

Response shape:
```json
{
  "success": true,
  "data": {
    "score": 0.0-1.0,
    "risk": "low|medium|high",
    "source": "which heuristic tier produced the score"
  }
}
```

## How to use it

- **Before interacting**: screen any unfamiliar counterparty, multisig signer, or fee-recipient address.
- **Token deployer checks**: run the deployer address through scoring before flagging a launch as interesting.
- **Bulk triage**: batch-screen addresses from a transfer-log pull; sort by risk before deeper analysis.

## Interpretation

- `score < 0.3` / low — no red flags from available heuristics (NOT a guarantee of safety)
- `score 0.3–0.6` / medium — some anomalies; do additional due diligence
- `score > 0.6` / high — multiple red flags; treat as hostile until proven otherwise

## Rules

- A LOW score means "no known flags", never "safe". Always pair with your own checks (holder distribution, liquidity lock, contract verification).
- If the endpoint returns 503 `degraded`, the scorer is temporarily down — retry later rather than guessing.
- This is read-only intelligence; it never transacts.

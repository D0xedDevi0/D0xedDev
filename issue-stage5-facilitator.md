---
name: Edge case discussion
about: A service behavior that the spec doesn't clearly cover — not a bug, but a gap
labels: edge-case
title: "Stage 5 fails to account for EIP-3009 / Permit2 facilitator gates — a valid paid call can 402 and be marked a hard failure"
---

## What service behavior did you encounter?

Bankr-hosted x402 endpoints (and any service using the EIP-3009 facilitator path) are **EIP-3009 / Permit2 gated**. A client that settles with a **raw on-chain USDC transfer** — the naive interpretation of Stage 5's "submit a valid payment per the payment terms" — will have the funds move on-chain, but the endpoint **still returns HTTP 402** because the resource server is waiting for the EIP-3009 `Authorization` signature, not a plain `transfer`.

This is a real, reproducible failure mode I've hit with Bankr endpoints. See also the facilitator fields that appear in real x402 terms: `extra.facilitatorAddress`, `extra.permit2Spender`, `facilitator` — none of which the current spec mentions.

## Which stage does this affect?

**Stage 5 (Payment Processing).** Indirectly Stages 6–7 (they depend on Stage 5 passing).

## What does the current spec say?

> **Pass condition:** The endpoint accepts the payment and returns a non-402 response.
> **Fail condition:** Endpoint returns 402 again (payment rejected)...

> **Failure severity:** Stage 5 failures are **hard failures** — a payment may have been submitted and the funds are not recoverable by the checker.

## What result do you think this should produce?

The spec should distinguish **three** Stage 5 outcomes, not two:

1. **Pass** — payment accepted, non-402 response.
2. **Hard fail** — payment was genuinely rejected (invalid signature, wrong amount, server 5xx after a *confirmed* on-chain transfer).
3. **Inconclusive / protocol-mismatch** — the checker did not honor the facilitator/EIP-3009 mechanism required by the terms, so funds moved but the endpoint correctly refused. This is a **checker bug**, not a service failure — it must NOT be recorded as a hard failure (which triggers immediate alerts and marks the service unreliable).

Because a raw transfer is a *valid* x402 settlement for `exact`-scheme non-facilitator endpoints, the checker must read `extra.facilitatorAddress` / `permit2Spender` and use the EIP-3009 path when present. The evidence record needs a field for the settlement mechanism used (e.g. `settlement: "eip3009" | "transfer" | "permit2"`).

## Does this affect interoperability?

**Yes — strongly.** Two "conforming" checkers would produce *opposite* results on the same healthy endpoint: one honors the facilitator and passes Stage 5; another does a raw transfer and flags a hard failure. That directly undermines the spec's reliability-scoring goal.

---

**Related gap — idempotency / double-charge:** Stage 5 spends real money with no idempotency-key field and no on-chain confirmation status. If a paid request times out and the checker retries, it can **double-pay** with no way to know. Suggest adding `idempotency_key`, `tx_confirmed` (bool), and `tx_status` (mined/pending/reorg) to the Stage 5 evidence fields.

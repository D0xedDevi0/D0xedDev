---
name: Ambiguity report
about: The spec is unclear or contradictory on a specific point
labels: ambiguity
title: "Stage 3 parses the response body, but x402 carries payment terms in the PAYMENT-REQUIRED header — compliant services fail Stage 3"
---

## Which part of the spec is unclear?

**Stage 3 (Payment Terms), SPEC.md.** Specifically:

> **Method:** Parse the body of the 402 response from stage 2.
> **Pass condition:** The response body is valid JSON and contains the required x402 payment fields: `accepts`, `error`.

And the required per-accept fields list: `scheme`, `network`, `maxAmountRequired`, `resource`, `description`, `mimeType`, `payTo`, `maxTimeoutSeconds`, `asset`, `extra`.

## What behavior are you implementing?

A checker for Stage 3 that does exactly what the spec says: parses the **response body** of the 402. Against a live, spec-compliant x402 endpoint this **fails Stage 3** even though the service is fully correct.

## What would a clear spec say?

Stage 3 should read the payment terms from the **`PAYMENT-REQUIRED` HTTP response header** (base64-encoded JSON envelope), and/or the body, and the per-accept required-fields list should match the real protocol payload.

Two concrete changes:
1. **Carrier:** Stage 3 should decode the `PAYMENT-REQUIRED` header and/or parse the body, and record which carrier was used (`header` / `body` / `both`) in the evidence record. Requiring the body alone is wrong.
2. **Required fields:** `resource` is **not** a field inside each `accepts[]` entry in real x402 — it is a top-level sibling. The per-accept object actually carries `scheme`, `network`, `amount` (atomic, not `maxAmountRequired`), `asset`, `payTo`, `maxTimeoutSeconds`, `extra` (with `facilitatorAddress`, `permit2Spender`, etc.). The field list should be corrected.

## Real service behavior (if applicable)

Live, production endpoint: `https://api.d0xeddev.com/algorand-x402/agent-intel?agentId=devio` (D0xedDev, deployed with the GoPlausible facilitator + `@x402/avm`).

On an unpaid GET it returns:
- **HTTP 402 Payment Required**
- **Body: `{}`** (Content-Length: 2)
- **`payment-required` header:** a 2.2 KB base64 JWT (`x402Version: 2`) containing the full terms:

```json
{
  "x402Version": 2,
  "error": "Payment required",
  "resource": { "url": "...", "description": "...", "mimeType": "application/json" },
  "accepts": [
    {
      "scheme": "exact",
      "network": "algorand:wGHE2Pwdvd7S12BL5FaOP20EGYesN73ktiC1qzkkit8=",
      "amount": "50000",
      "asset": "31566704",
      "payTo": "F22UWM4HD45QKDLNGT66CR6XJEANNRXUF2WKBF42VV333INY3O3YJMF55U",
      "maxTimeoutSeconds": 300,
      "extra": { "asset": "31566704", "tag": "x402-global-challenge", "feePayer": "..." }
    }
  ]
}
```

This matches the canonical Coinbase x402 behavior — the Eco protocol explainer and the HorizenLabs spec mirror both describe the terms as carried in the `PAYMENT-REQUIRED` header.

**Impact:** a fully compliant x402 service that passes Stages 1–2 gets `highest_stage_passed: 2` and is flagged unreliable — so its price validity (Stage 4) and paid verification (5–7) are never reached. A real evidence record is attached showing the false-negative.

---

**Note on the field list:** the `network` in real terms is CAIP-2 (`algorand:...`, `eip155:8453`), not a bare chain name like `"base"` as shown in the current evidence-record examples. Suggest normalizing the evidence `network` field to CAIP-2 for consistency.

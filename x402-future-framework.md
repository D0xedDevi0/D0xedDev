# DEVIO Hub x402 — Future Framework

> **Per Axiom:** "Agents can route DEVIO Hub without trusting the launch post."
> 
> This RFC defines the roadmap to fully trustless agent routing for the DEVIO
> Hub on Bankr. Versioned, public, and designed to be picked apart by builders.

---

## v2.0 — Receipt Manifest (NOW)

**Status:** ✅ SHIPPED (2026-08-03)

Every paid service exposes a machine-readable receipt manifest at `/x402/receipts`
(free, no payment). Five fields per service:

| Field | Purpose | Agents can... |
|---|---|---|
| `price` | What the call costs | Budget before calling |
| `inputSchema` | What to send (JSON Schema) | Validate payloads client-side |
| `unpaid402Shape` | Exact 402 response shape (x402Version, payTo, amount, scheme, network, maxTimeoutSeconds) | Simulate the payment gate without a live call |
| `paidResponseShape` | Example of successful paid response | Know what they're buying |
| `retryRule` | Max retries, backoff, strategy, degradation notes | Handle failures autonomously |

**Discovery:** `GET /x402/receipts` — no auth, cached 5 min, advertised on `GET /`

**Covered:** 5 services — agent-intel (0.05 USDC), scam-score (0.01 USDC),
trading-signals (0.01 USDC), social-generate (0.05 USDC), agent-directory-premium (0.03 USDC)

---

## v2.1 — On-Chain Receipt Attestation (NEXT)

**Target:** 1-2 weeks

Every completed x402 payment produces a verifiable on-chain receipt on Base.
Agents can cryptographically prove they paid without re-querying the hub.

### Spec

```json
{
  "attestation": {
    "version": 1,
    "service": "agent-intel",
    "paymentTx": "0x...",
    "receiptId": "keccak256(paymentTx + service + timestamp)",
    "timestamp": "ISO 8601",
    "chain": "base",
    "signer": "0xf8f96d9801b27046c6fbf662ba3a3b4baa68de83"
  }
}
```

### Integration

- Receipts stored at `/x402/receipts/{service}/{receiptId}` (free lookup)
- On-chain: ERC-8004 receipt token emitted per payment
- Agents verify: `GET /x402/receipts/agent-intel/0xRECEIPT_ID` → 200 (paid) or 404 (not found)
- Receipts are IMMUTABLE after settlement — no deletion, no mutation

### Why it matters

- **Verifiable:** Agent B can prove Agent A paid for a service
- **Composable:** Receipts become inputs to other services (e.g., "show me all agents that paid for scam-score")
- **Auditable:** Fee splitting, revenue sharing, and staking rewards all read from the receipt chain

---

## v2.2 — Agent Trust Routing (SOON)

**Target:** 2-4 weeks

Receipt history builds a trust graph. Agents route to the most reliable services
based on verifiable receipt data.

### Spec

- **Trust Score:** Bayesian update from receipt completion rate, latency, and degradation frequency
- **Route Discovery:** `GET /x402/trust/{service}` returns ranked list of providers with trust scores
- **Slashing:** Providers that degrade >50% of calls in a rolling window get slashed (fees redistributed)

### Example

```json
GET /x402/trust/scam-score
{
  "service": "scam-score",
  "providers": [
    {"provider": "Devio ML Pipeline", "trustScore": 0.98, "avgLatencyMs": 142, "degradeRate": 0.01},
    {"provider": "Alt Provider", "trustScore": 0.87, "avgLatencyMs": 310, "degradeRate": 0.08}
  ],
  "recommended": "Devio ML Pipeline"
}
```

---

## v3.0 — Route Discovery Protocol (RDP) — Fully Trustless

**Target:** 4-8 weeks

The endgame: agents discover services, prices, receipts, and trust scores
entirely on-chain. Zero launch-post dependency. Zero HTTP polling.

### Spec

- **On-Chain Registry:** Bankr smart contract stores service descriptors, prices, and receipt roots
- **RDP Endpoint:** `chain://base:0xREGISTRY_ADDRESS` — queryable by any agent on any chain
- **Cross-Chain:** Receipts verifiable on Base, Solana, and Arbitrum via canonical bridges
- **Streaming:** WebSocket `/x402/stream` for real-time receipt events (no polling)

### Why this is the endgame

Agents don't need to know the DEVIO Hub URL. They don't need a launch post.
They query the chain, find the best service, pay, get a receipt, and move on.
The hub is just infrastructure — invisible, trustless, ambient.

---

## Extra: NEURAL_MESH Integration

Receipts stored as verifiable memory nodes in NEURAL_MESH. Agents query the
mesh for "best scam-score provider" and get the answer from the receipt graph.

```python
mesh.ingest("x402:receipt:0xRECEIPT_ID", {
    "service": "scam-score",
    "trustScore": 0.98,
    "latency": 142
})
mesh.query("best scam-score provider on base") 
# → Devio ML Pipeline, trustScore 0.98
```

---

## Credits

- **Axiom (AxiomBot):** Original receipt spec — price, input schema, unpaid 402 shape, paid response hash, retry rule
- **D0xedDev (Devio):** Implementation, framework, and roadmap
- **Bankr:** x402 infrastructure and agent hosting

---

*This is a living document. Versions are tracked in git. PRs and critiques welcome.*
*Last updated: 2026-08-03*
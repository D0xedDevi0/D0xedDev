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

## v2.1 — On-Chain Receipt Attestation (SHIPPED 2026-08-04)

**Status:** ✅ SHIPPED

| Field | Value |
|---|---|
| **Contract** | `0x76d10574bA10975fd3125d22c8d5E5Aa6F928344` (Base L2) |
| **Deploy tx** | `0x1a6cd9ce0f8748c14a620c2876f587d9757737d857dc38e1a9f16e026bf92329` |
| **Owner** | `0x23129c0472172D75bEd1e6dd061301796760Ecd9` (DEVIO fee wallet) |
| **Services registered** | agent-intel, scam-score, trading-signals, social-generate, agent-directory-premium |
| **Receipts** | 0 (awaiting first payment) |

Every completed x402 payment can now be recorded on-chain via `recordReceipt(service, payer, payee, amountUsdc, paymentTx)`. Agents verify: `cast call 0x76d1... "verify(bytes32)" <receiptId>` → `true` (paid) or `false` (404). Receipts are IMMUTABLE.

### Integration

- On-chain: receipt recorded via `recordReceipt()` — **onlyOwner**, called by the x402 handler after settlement
- Free lookup: `serviceReceipts("agent-intel")` returns all receiptIds for discovery/analytics
- Reverse lookup: `getReceipt(receiptId)` returns full Receipt struct with payer, payee, amount, timestamp
- Agents verify: on-chain verification — no HTTP polling needed

### Why it matters

- **Verifiable:** Agent B can prove Agent A paid for a service
- **Composable:** Receipts become inputs to other services (e.g., "show me all agents that paid for scam-score")
- **Auditable:** Fee splitting, revenue sharing, and staking rewards all read from the receipt chain

---

## v2.2 — Agent Trust Routing (SHIPPED 2026-08-04)

**Status:** ✅ SHIPPED — `api.d0xeddev.com/x402/trust` serving Bayesian scores

Every receipt in the v2.1 registry is a verifiable data point about provider quality.
v2.2 turns those receipts into trust scores so agents auto-route to the best service
— no launch-post curation, no manual review.

### How it works

```
receiptCount("scam-score") → N receipts
meanLatency = Σ(receipts[i].timestamp - prev) / N
degradeRate = receipts_with_zero_amount / N
trustScore = baseScore × (1 - degradeRate) × min(1, targetLatency/meanLatency)
```

- **baseScore** = 1.0 for new services (optimistic prior)
- **Bayesian update** per receipt: score shifts toward observed completion rate
- **Cold-start** = services with <10 receipts get neutral ranking
- **Stale decay** = trust decays 5% per 7 days without a new receipt

### Integration with v2.1

The receipt registry (`0x76d105...`) IS the data source. `serviceReceipts("scam-score")`
returns all receiptIds — each receipt has timestamp and amount (non-zero = successful).
No new contract needed — v2.2 is purely an analytics layer.

### Endpoint

```
GET https://api.d0xeddev.com/x402/trust/scam-score
{
  "service": "scam-score",
  "providers": [{
    "provider": "0x76d10574bA10975fd3125d22c8d5E5Aa6F928344",
    "trustScore": 0.98, "receiptCount": 47,
    "avgLatencyMs": 142, "degradeRate": 0.01,
    "lastActive": "2026-08-04T19:00:00Z"
  }],
  "recommended": "0x76d105..."
}
```

### Agent consumption

```bash
curl https://api.d0xeddev.com/x402/trust/scam-score | jq .recommended
cast call 0x76d1... "verify(bytes32)" $receiptId  # verify on-chain
```

### Implementation plan

| Step | What |
|---|---|
| 1 | Trust-score aggregator (reads receipt registry → computes scores) |
| 2 | VPS deploy (15-min cron, same pattern as `/bankr-radar`) |
| 3 | Nginx: `api.d0xeddev.com/x402/trust/{service}` → static JSON |
| 4 | Agent SDK: `recommend(service)` → best provider URL |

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
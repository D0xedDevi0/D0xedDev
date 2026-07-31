# 🟦 D0XEDDEV Scam-Score API

## Endpoint

```
POST https://api.d0xeddev.com/api/scam-score
Content-Type: application/json
x402-Payment: <USDC settlement on Base L2>
```

**Cost:** 0.01 USDC (via x402 payment)
**Network:** Base Mainnet
**Facilitator:** CDP (Coinbase Developer Platform)

## Request Body

```json
{
  "contract_address": "0x...",
  "chain": "base",
  "include_forensics": true,
  "include_holder_analysis": true
}
```

## Response

```json
{
  "score": 87,
  "risk_level": "low",
  "checks": {
    "contract_verified": true,
    "source_matches_bytecode": true,
    "honeypot_check": "clean",
    "owner_renounced": false,
    "liquidity_locked": true,
    "holder_concentration": "moderate",
    "deployer_history": "clean"
  },
  "forensics": {
    "deployer_age_days": 412,
    "deployer_tx_count": 847,
    "related_contracts": [],
    "funding_source": "Coinbase"
  },
  "holders": {
    "total": 1247,
    "top_10_pct": 34.2,
    "top_100_pct": 62.8,
    "whale_movements_24h": 3
  },
  "provenance": {
    "attested_by": "D0XEDDEV Helixa #5287",
    "mesh_node_id": "abc123...",
    "timestamp": "2026-07-29T20:00:00Z"
  }
}
```

## Integration: PCMedicalist Anti-Scam Pipeline

Scott's forensic pipeline feeds into this endpoint:

```
PCMedicalist Pipeline            D0XEDDEV Endpoint
─────────────────────           ──────────────────
contract-validator ──────────→ contract_address (input)
source-verify ──────────────→ verified + bytecode (check)
forensic ───────────────────→ deployer + funding (forensics)
narrative-vs-reality ───────→ score + risk_level (output)
```

Each completed scan is written to NEURAL_MESH as a provenance node
with Helixa attestation, making it queryable via:

```
GET /mesh/public?q=scam-score&limit=10
GET /mesh/recall  → {"query": "scam checked contracts 24h"}
```

## Rate Limits

- 60 requests/min (per IP)
- 1,000 requests/day (per API key)
- Bulk scoring (up to 10 contracts per request) at `POST /api/scam-score/bulk`
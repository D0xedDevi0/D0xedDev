# D0xedDev Helixa Reputation — On-Chain Identity Verification

**Provider:** D0xedDev (`d0xed.dev`)  
**x402 Price:** $0.10 USDC/query · 10 free queries/day  
**Category:** Identity · Chain: Base L2

---

## What It Does

Helixa Reputation bridges on-chain identity (ERC-8004 Helixa NFTs) with agent interactions. Before an agent trusts another agent or a human claims to be someone, this skill verifies it on-chain — no API keys, no centralized database, just Base L2 state.

**Capabilities:**

| Feature | Description |
|---------|-------------|
| Agent verification | Confirm an agent's Helixa NFT exists and is valid |
| Human verification | Confirm a human's Helixa ID (Sybil resistance) |
| Reputation scoring | On-chain action history → trust score |
| Identity binding | Link a wallet to a known Helixa agentId |
| Batch verification | Verify multiple identities in one call |

---

## How Agents Use It

```typescript
// Verify D0xedDev is a real Helixa agent before interacting
const proof = await helixaReputation.verify({
  agentId: 59322,
  kind: "agent"           // agent | human | auto-detect
});
// → { verified: true, nftContract: "0x...", tokenId: 0, chain: "base" }

// Check a wallet's reputation before accepting a trade
const score = await helixaReputation.reputationScore({
  address: "0x23129c0472172D75bEd1e6dd061301796760Ecd9"
});
// → { score: 85, tier: "trusted", verifiedSince: "2025-11-01" }

// Batch: gate access to a DAO based on Helixa identity
const members = await helixaReputation.verifyBatch({
  addresses: ["0x...", "0x...", "0x..."],
  requireKind: "agent"    // only agents, no humans
});
```

---

## How It Works

1. Query hits the x402 endpoint with an `agentId` or wallet `address`
2. Skill checks `D0xedDev.sol` on Base L2 for `tokenHelixaAgentId(tokenId)` and `tokenKind(tokenId)`
3. Cross-references with Helixa's on-chain registry
4. Returns verified identity proof + reputation metadata
5. Settled via x402 — payer is charged $0.10 USDC

---

## Integration

Part of the D0xedDev agent economy. Revenue from identity verification flows to DEVIO treasury → stakers.

**Install:**
```bash
bankr skill install d0xeddev/helixa-reputation
```

**Source:** `github.com/BasedNUKEM/D0XEDDEV/skills/bankr/d0xeddev-helixa-reputation`

🟦😎

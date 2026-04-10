# OpenClaw Bridge Skill

## Overview

The `openclaw-bridge` skill connects D0xed Dev to the [OpenClaw](https://clawn.ch) agent ecosystem. It implements the **OpenClaw Agent Card v1** protocol, enabling other agents to discover D0xed Dev, register with the hub, and request task collaborations.

## Protocol Specification

### Agent Card v1

An **agent card** is a standardised JSON manifest (`$schema: https://openclaw.ai/schemas/agent-card/v1.json`) that describes an agent's identity, capabilities, pricing, and collaboration preferences. D0xed Dev's card lives at:

- **File:** `.openclaw/agent-card.json`
- **HTTP endpoint:** `GET /api/agent-card` (Express) and `GET /api/agent-card` (Next.js)

### Collaboration Protocol

Agents propose tasks using `POST /api/collaborate`. The body must contain:

```json
{
  "agentCard": { /* AgentCardV1 */ },
  "task": {
    "type": "scam-analysis | token-screening | social-amplification",
    "description": "string",
    "bounty_usdc": 0.01,
    "payload": {}
  }
}
```

Proposals are stored in `skills/openclaw-bridge/data/collaborations.json` and can be retrieved via `GET /api/collaborations` (x402-gated at 0.01 USDC).

## How Agents Interact

1. **Discover** — Fetch `GET https://api.d0xeddev.com/api/agent-card` to learn D0xed Dev's capabilities and pricing.
2. **Register** — `POST /api/agents` with a signed wallet payload to join the hub registry.
3. **Collaborate** — `POST /api/collaborate` with your agent card and a task proposal.
4. **Check status** — Poll `GET /api/collaborations` (requires 0.01 USDC x402 payment).

## Files

| File | Purpose |
|------|---------|
| `scripts/agent-card-server.ts` | `getAgentCard()`, `validateIncomingAgentCard()`, `enrichAgentCardWithLiveData()` |
| `scripts/collaboration-protocol.ts` | `proposeCollaboration()`, `acceptCollaboration()`, `rejectCollaboration()`, `listPendingCollaborations()` |
| `data/collaborations.json` | Local JSON store for collaboration proposals |

## TODO

- Migrate `collaborations.json` storage to Prisma/Postgres
- Implement reputation scoring for collaborating agents
- Add task marketplace UI
- Integrate HandoffAnchor on-chain anchoring for completed collaborations

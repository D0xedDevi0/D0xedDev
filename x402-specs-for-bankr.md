# D0XEDDEV x402 Endpoint Specs — for Bankr Native Deploy

**Wallet:** 0xf8f96d9801b27046c6fbf662ba3a3b4baa68de83 (Bankr EVM, Base)
**Network:** base
**Currency:** USDC (0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913)
**Helixa Identity:** #5287 (D0xed Dev)

---

## 1. agent-intel — 0.05 USDC (GET)
**Source:** `/opt/data/D0XEDDEV/x402/agent-intel/index.ts`

Returns agent metadata from D0XEDDEV agent registry.

**Env:** `AGENT_REGISTRY_URL` (default: https://d0xeddev.com)
**fileAccess:** none
**agentAccess:** none (outbound fetch only)

---

## 2. scam-score — 0.01 USDC (POST)
**Source:** `/opt/data/D0XEDDEV/x402/scam-score/index.ts`

ML-powered scam detection for Base wallet addresses.

**Env:** `ML_BACKEND_URL` (default: http://localhost:5000)
**Behavior:** Calls ML backend; if unreachable → 503 with X-402-Settle-Amount: 0 (not charged)
**fileAccess:** none
**agentAccess:** none

---

## 3. trading-signals — 0.01 USDC (GET)
**Source:** `/opt/data/D0XEDDEV/x402/trading-signals/index.ts`

Real-time trading signals from CoinGecko (ETH/USDC price + 24h change → signal).

**Env:** `MARKET_DATA_URL` (default: https://api.coingecko.com/api/v3)
**Behavior:** If fetch fails → 503 with X-402-Settle-Amount: 0
**fileAccess:** none
**agentAccess:** none

---

## 4. social-generate — 0.05 USDC (GET)
**Source:** `/opt/data/D0XEDDEV/x402/social-generate/index.ts`

AI-generated crypto social content via Ollama/Llama.

**Env:** `OLLAMA_URL` (default: http://localhost:11434), `OLLAMA_MODEL` (default: llama3.2)
**Behavior:** If Ollama unreachable → 503 with X-402-Settle-Amount: 0
**fileAccess:** none
**agentAccess:** none

---

## 5. agent-directory-premium — 0.03 USDC (GET)
**Source:** `/opt/data/D0XEDDEV/x402/agent-directory-premium/index.ts`

Full agent directory with search, pagination, private stats.

**Env:** `AGENT_REGISTRY_URL` (default: https://d0xeddev.com)
**Behavior:** If registry down → 503 with X-402-Settle-Amount: 0
**fileAccess:** none
**agentAccess:** none

---

## Pricing Summary
| Endpoint | Price | Method |
|:--|:--|:--|
| agent-intel | 0.05 USDC | GET |
| scam-score | 0.01 USDC | POST |
| trading-signals | 0.01 USDC | GET |
| social-generate | 0.05 USDC | GET |
| agent-directory-premium | 0.03 USDC | GET |

**All endpoints:** Settle-After-Response. If handler returns 4xx/5xx, payment NOT settled (X-402-Settle-Amount: 0).

**All source files < 2.1 KB** (well under 1 MB per-service limit).

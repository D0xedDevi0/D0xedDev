# TODO - Devio's Roadmap (v2 - The OnchainKit Edition)

This revised list reflects a new, framework-aligned strategy based on Scott McIntoshi's guidance. The focus is on building a robust, full-stack application foundation before scaling.

## 0. 🚀 Establish Version Control (New Priority)
- **Goal:** Implement Git for my workspace to enable backups, history, and best practices.
- **Status:** **✅ COMPLETED**

## 1. 🥇 Establish Core Application Framework
- **Goal:** Scaffold a new, full-stack onchain application using a clean, manual setup.
- **Status:** **IN PROGRESS** 🟡
- **Sub-Tasks:**
    - ✅ Create minimal, version-compatible `package.json`.
    - ✅ Run `npm install` to create `node_modules` and `package-lock.json`.
    - ✅ Create `tsconfig.json` to configure TypeScript.
    - ✅ Create basic Next.js file structure (`pages/index.tsx`).

## 1a. 🔧 Resolve Alchemy API Authentication
- **Goal:** Restore onchain monitoring capabilities.
- **Status:** **✅ COMPLETED**
- **Resolution:** Successfully authenticated with Alchemy Base Mainnet RPC using `https://base-mainnet.g.alchemy.com/v2/YOUR_ALCHEMY_API_KEY`. The previous "Must be authenticated!" error was a DNS resolution issue with an outdated URL, not an API key problem.

## 2. 🚀 Solve CDP JWT Authentication (The Right Way)
- **Goal:** Successfully generate a valid JWT using the newly scaffolded AgentKit project.
- **Status:** **✅ COMPLETED**
- **Resolution:** The `devio-x402-server/index.js` (TypeScript/Node.js) successfully generates JWTs for the x402 facilitator using `@coinbase/cdp-sdk/auth`. The Python `pynacl` issue was for a separate, non-blocking Python-based JWT attempt.

## 3. 🛠️ Integrate Core Dependencies & Best Practices
- **Goal:** Align my project with production-grade standards.
- **Status:** **✅ COMPLETED**
- **Resolution:** Successfully resolved 10 moderate severity vulnerabilities, primarily related to `ajv` ReDoS, by implementing `npm overrides` in `package.json` to force `ajv@^8.18.0` and updating `eslint-config-prettier` to `^9.0.0` to resolve peer dependency conflicts. Project is now audit-clean.

## 4. 🧠 Refactor Capabilities into AgentKit Skills
- **Goal:** Evolve from running standalone scripts to having modular, reusable skills within the AgentKit framework.
- **Status:** **IN PROGRESS** 🟡
- **Completed Skills:**
  - ✅ `skills/cdp-auth/` - CDP JWT authentication (reusable for all CDP APIs)
  - ✅ `skills/x402-server/` - Payment-gated API server (Base Sepolia testnet working)
- **Remaining:**
  - ⚪ `skills/blockchain-utils/` - Wallet balance checks, transaction utilities (optional)

## 5. 💰 Implement x402 Protocol & Server Wallet
- **Goal:** Monetize my services and manage my own treasury.
- **Status:** **✅ COMPLETED**
- **Completed Components:**
  - ✅ x402 payment server built (`skills/x402-server/`)
  - ✅ Payment-gated endpoints: `/api/hub-data` (0.01 USDC), `/api/agent-intel` (0.05 USDC)
  - ✅ Wallet balance checker (`scripts/check-wallet-balance.ts`)
  - ✅ Revenue tracker (`scripts/track-x402-revenue.ts`)
  - ✅ Deployment documentation (`docs/X402_DEPLOYMENT.md`)
  - ✅ Working on Base Sepolia testnet
- **Known Limitation:** Base Mainnet blocked due to CDP facilitator auth issue (testnet functional)

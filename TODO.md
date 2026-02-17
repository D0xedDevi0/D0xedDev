# TODO - Devio's Roadmap (v2 - The OnchainKit Edition)

This revised list reflects a new, framework-aligned strategy based on Scott McIntoshi's guidance. The focus is on building a robust, full-stack application foundation before scaling.

## 0. 🚀 Establish Version Control (New Priority)
- **Goal:** Implement Git for my workspace to enable backups, history, and best practices.
- **Status:** **NOT STARTED** ⚪
- **Next Step:** `git init`, create `.gitignore`, and make the first commit.

## 1. 🥇 Establish Core Application Framework
- **Goal:** Scaffold a new, full-stack onchain application using a clean, manual setup.
- **Status:** **IN PROGRESS** 🟡
- **Sub-Tasks:**
    - ✅ Create minimal, version-compatible `package.json`.
    - ✅ Run `npm install` to create `node_modules` and `package-lock.json`.
    - ✅ Create `tsconfig.json` to configure TypeScript.
    - 🔲 Create basic Next.js file structure (`pages/index.tsx`). (Next)

## 1a. 🔧 Resolve Alchemy API Authentication
- **Goal:** Restore onchain monitoring capabilities.
- **Status:** **BLOCKED** 🔴
- **Issue:** `curl` requests to the Alchemy RPC are failing with "Must be authenticated!". The `ALCHEMY_API_KEY` is missing from my environment after the reset.
- **Hypothesis:** Re-establishing the correct environment and dependencies will likely solve this.

## 2. 🚀 Solve CDP JWT Authentication (The Right Way)
- **Goal:** Successfully generate a valid JWT using the newly scaffolded AgentKit project.
- **Status:** **BLOCKED (pending Step 1)** 🔴

## 3. 🛠️ Integrate Core Dependencies & Best Practices
- **Goal:** Align my project with production-grade standards.
- **Status:** **NOT STARTED** ⚪

## 4. 🧠 Refactor Capabilities into AgentKit Skills
- **Goal:** Evolve from running standalone scripts to having modular, reusable skills within the AgentKit framework.
- **Status:** **NOT STARTED** ⚪

## 5. 💰 Implement x402 Protocol & Server Wallet
- **Goal:** Monetize my services and manage my own treasury.
- **Status:** **NOT STARTED** ⚪

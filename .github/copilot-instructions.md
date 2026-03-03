# Copilot Instructions for D0xedDev Agent Hub

## Project Overview

D0xedDev Agent Hub is a monorepo for an AI agent hub built on Base L2. It includes a Next.js frontend, an Express.js x402-payment-gated API server, Solidity smart contracts, a Python ML scam-detection model, and a library of TypeScript/Python agent skills.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, Tailwind CSS 4 |
| Backend API | Express.js 5 (ESM), x402 payment middleware, Prisma ORM |
| Blockchain | Solidity (Hardhat), Base L2, ethers.js v6 |
| ML | Python 3.11, scikit-learn |
| Monitoring | Sentry, PM2, Vercel Analytics |
| Payments | x402 protocol with USDC on Base |

## Repository Structure

```
/                          # Root — Next.js frontend workspace
├── app/                   # Next.js App Router pages and API routes
│   ├── api/               # Next.js API route proxies (route.ts files)
│   ├── components/        # React components
│   ├── agents/            # Agent directory page
│   ├── intel/             # Intel hub page
│   ├── revenue/           # Revenue dashboard page
│   ├── token/             # Token dashboard pages
│   ├── trading/           # Trading dashboard pages
│   └── social/            # Social engine pages
├── lib/                   # Shared TypeScript libraries (agent-registry, llm-router, etc.)
├── contracts/             # Solidity source files (DEVIO.sol, DevioFlywheel.sol, etc.)
├── devio-contracts/       # Hardhat project for contract compilation and deployment
├── devio-x402-server/     # Express.js backend (ESM, separate package.json)
│   ├── routes/            # Route modules (tasks.js, agents.js, trading.js, etc.)
│   ├── middleware/        # x402 payment middleware
│   ├── lib/               # Server-side libraries (multi-agent, etc.)
│   └── prisma/            # Prisma schema and migrations for the server
├── skills/                # Agent skill modules (trading-engine, social-engine, etc.)
├── scripts/               # Deployment and utility scripts
├── ml/                    # Python ML scam-detection model and server
├── prisma/                # Prisma schema (root, if used by frontend)
└── docs/                  # Documentation
```

## Build, Lint, and Test Commands

### Frontend (Next.js) — run from root

```bash
npm ci                     # Install dependencies
npm run lint               # ESLint (TypeScript/JSX)
npx tsc --noEmit           # Type-check without emitting
npm run build              # Production build
npm run dev                # Development server
```

### Backend (devio-x402-server) — run from `devio-x402-server/`

```bash
cd devio-x402-server
npm ci                     # Install server dependencies
node index.js              # Start the server (requires .env)
```

### Contracts — run from `devio-contracts/`

```bash
npm run contracts:compile  # Compile Solidity contracts via Hardhat
```

### ML Model — run from root

```bash
python -m py_compile ml/server.py   # Syntax check
python -m ml.server                 # Start ML server (requires dependencies)
```

## Coding Conventions

- **TypeScript** for all frontend code and root-level libraries. Use strict mode.
- **JavaScript (ESM)** for the `devio-x402-server/` backend (`"type": "module"` in its package.json).
- **ESLint + Prettier** enforced. Run `npm run lint` before committing.
- Unused variables prefixed with `_` are allowed (`@typescript-eslint/no-unused-vars` with `argsIgnorePattern: "^_"`).
- `@typescript-eslint/no-explicit-any` is set to warn — avoid `any` where possible.
- Use path aliases: `@/*` maps to the repo root (configured in `tsconfig.json`).
- React components use `.tsx` files; utility/library code uses `.ts`.
- Solidity contracts live in `contracts/` and are compiled via `devio-contracts/`.

## Environment Variables

See `.env.example` for the full list of required environment variables. Key groups:
- **x402 / CDP**: Payment server config, Coinbase CDP keys
- **Alchemy**: RPC endpoint for Base Mainnet
- **Database**: PostgreSQL connection string for Prisma
- **Sentry**: Error tracking DSNs and auth tokens
- **LLM Router**: API keys for OpenAI, Anthropic, Groq
- **Social / Twitter**: OAuth credentials for the social engine

Never commit `.env` or secret values. The `.gitignore` already excludes `.env`, `.env.local`, `.env.production`, and `CDP_API_KEY.json`.

## Security Considerations

- All x402-gated endpoints require USDC payment via the x402 protocol middleware.
- Wallet private keys (trading, flywheel, anchor) must be dedicated hot wallets with minimal funds.
- Rate limiting is configured via `RATE_LIMIT_WINDOW_MS` and `RATE_LIMIT_MAX_REQUESTS`.
- Agent registration uses wallet signature verification (`ethers.verifyMessage`).
- Never store or log private keys, API secrets, or bearer tokens in code or CI output.

## CI Workflow

The CI pipeline (`.github/workflows/ci.yml`) runs on pushes to `main`/`develop` and PRs to `main`. It checks:
1. **Frontend**: lint, type-check, and Phase 6/7 page verification
2. **Server**: import smoke test and route structure validation
3. **Multi-Agent Library**: schema helper unit tests
4. **Trading Engine**: script file existence and export verification
5. **ML Server**: Python syntax check

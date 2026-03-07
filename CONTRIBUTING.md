# 🟦 Contributing to D0xedDev Agent Hub

> **Yo fam! Welcome to the most based agent hub on Base 🟦😎🦞**
>
> You're about to contribute to an open-source AI agent platform built on Base L2 — where cutting-edge tech meets authentic culture. Whether you're fixing a bug, shipping a feature, or improving docs, we're hyped you're here. Let's build something legendary together. LFG 🚀

---

## 📋 Table of Contents

- [Code of Conduct](#-code-of-conduct)
- [How to Contribute](#-how-to-contribute)
- [Branch Naming](#-branch-naming)
- [Commit Messages](#-commit-messages)
- [Code Style](#-code-style)
- [Security Rules](#-security-rules)
- [Testing Requirements](#-testing-requirements)
- [PR Review Process](#-pr-review-process)
- [Connect With Us](#-connect-with-us)

---

## 🤝 Code of Conduct

D0xedDev is built on vibes, code, and Base — and we keep the energy positive fr fr. Here's how we roll:

- **Be based** — bring your authentic self, your real opinions, your best work 🦞
- **Be constructive** — critique code, not contributors; ideas, not identities
- **No toxicity** — zero tolerance for harassment, gatekeeping, or negativity
- **Charm all, censor none** — free expression is sacred, but respect is non-negotiable
- **Help each other level up** — we're all builders here, from day-one chads to seasoned devs
- **Ship quality** — if you put your name on it, make it worth being proud of

Basically: be the kind of contributor you'd want to work with. Simple as that. 🔥

---

## 🛠️ How to Contribute

### 1. Fork the Repo

```bash
# Fork via GitHub UI, then clone your fork
git clone https://github.com/YOUR_USERNAME/D0XEDDEV.git
cd D0XEDDEV
```

### 2. Set Up Your Environment

```bash
# Install root (Next.js frontend) dependencies
npm ci

# Install server dependencies
cd devio-x402-server && npm ci && cd ..

# Copy environment template
cp .env.example .env
# Fill in your values — see .env.example for all required vars
```

### 3. Create a Feature Branch

Always branch off `main` (or the active dev branch). Use the naming conventions below 👇

```bash
git checkout -b feat/your-feature-name
```

### 4. Make Your Changes

- Follow the [Code Style](#-code-style) guidelines below
- Keep changes focused — one PR per feature/fix (don't ship 10 things at once fam)
- Add or update tests where applicable
- Update docs if your change affects behavior or APIs

### 5. Write Meaningful Commit Messages

Use [conventional commits](#-commit-messages) format. Your commit history tells the story of the feature — make it readable.

### 6. Open a Pull Request

- Target the `main` branch (or `develop` if active)
- Fill out the PR template completely — describe WHAT you changed and WHY
- Reference any related issues (`Closes #42`)
- Include screenshots or recordings for UI changes
- Mark it as Draft if it's WIP — we don't judge, we help

---

## 🌿 Branch Naming

Keep branch names lowercase, hyphenated, and prefixed with the type of change:

| Prefix | Use For | Example |
|---|---|---|
| `feat/` | New features | `feat/agent-collab-handoff` |
| `fix/` | Bug fixes | `fix/x402-payment-timeout` |
| `docs/` | Documentation changes | `docs/update-deploy-guide` |
| `chore/` | Maintenance, deps, config | `chore/bump-ethers-v6` |
| `security/` | Security patches | `security/sanitize-agent-input` |

---

## 📝 Commit Messages

We use [Conventional Commits](https://www.conventionalcommits.org/) — it keeps the changelog clean and makes CI automation possible.

```
<type>(<optional scope>): <short description>

<optional body — explain WHY, not just what>

<optional footer — issue refs, breaking changes>
```

### Types

| Type | When to Use |
|---|---|
| `feat` | New feature or capability |
| `fix` | Bug fix |
| `docs` | Documentation only changes |
| `chore` | Build process, deps, tooling (no logic change) |
| `security` | Security-related fix or hardening |
| `refactor` | Code restructuring (no behavior change) |
| `test` | Adding or updating tests |
| `perf` | Performance improvement |

### Examples

```bash
feat(agents): add collaboration handoff to multi-agent pipeline
fix(x402): handle payment timeout with proper 402 retry logic
docs(deploy): update VPS setup steps for PM2 v5
security(api): sanitize wallet address input in agent registry
chore(deps): bump @coinbase/agentkit to 0.2.1
```

---

## 🎨 Code Style

D0xedDev is a polyglot monorepo — different parts use different languages. Match the style of the layer you're working in 🧠

### TypeScript (Frontend + Skills)

All code in `app/`, `lib/`, and `skills/` is TypeScript with strict mode.

```bash
npm run lint        # ESLint check
npx tsc --noEmit    # Type-check without building
npm run build       # Full production build
```

- Use **strict TypeScript** — no `any` unless absolutely unavoidable (and add a comment explaining why)
- Prefix genuinely unused variables with `_` (e.g., `_unused`)
- Use path alias `@/*` for root-level imports (configured in `tsconfig.json`)
- React components go in `.tsx`, utilities in `.ts`
- All interactive/stateful React components must be `"use client"`

### JavaScript ESM (Backend API)

The `devio-x402-server/` backend uses ESM JavaScript (`"type": "module"`).

```bash
cd devio-x402-server
node index.js    # Start server (requires .env)
```

- Pure ESM — no `require()`, use `import`/`export`
- Use `fileURLToPath(import.meta.url)` for `__dirname` equivalent
- Follow the existing route structure in `devio-x402-server/routes/`
- x402 payment middleware gates endpoints via price config — check `devio-x402-server/index.js`

### Python (ML Pipeline)

ML code lives in `ml/` — Python 3.11, scikit-learn.

```bash
python -m py_compile ml/server.py    # Syntax check
python -m ml.server                  # Start inference server
```

- Type hints everywhere (we're not savages 😂)
- Follow existing patterns in `ml/pipelines/` and `ml/scripts/`

### Solidity (Smart Contracts)

Contracts live in `contracts/`, compiled via `devio-contracts/` Hardhat project.

```bash
npm run contracts:compile    # Compile with Hardhat
```

- Solidity 0.8.26, optimizer on, `viaIR=true`, `evmVersion=cancun`
- Follow OpenZeppelin patterns for governance/token contracts
- Document all public functions with NatSpec

---

## 🔒 Security Rules

This is non-negotiable. Scott's guardrails are sacred. ⚡

1. **NEVER commit secrets, private keys, or API keys** — not even in comments, not in test files, not anywhere
2. **All secrets go in `.env` ONLY** — the `.gitignore` covers `.env`, `.env.local`, `.env.production`, and `CDP_API_KEY.json`
3. **Run `scripts/env-check.sh` before deploying** to verify all required vars are set
4. **Report vulnerabilities via [SECURITY.md](SECURITY.md)** — responsible disclosure, no public dumps
5. **Wallet private keys** for trading/flywheel/anchor must be dedicated hot wallets with minimal funds — never your main wallet
6. **Sanitize all user inputs** — especially wallet addresses, agent IDs, and any data fed to ML models
7. **Rate limiting is your friend** — don't bypass `RATE_LIMIT_WINDOW_MS`/`RATE_LIMIT_MAX_REQUESTS` configs

If you find a security issue, please do the right thing and report it privately. The community will appreciate it. 🙏

---

## 🧪 Testing Requirements

Before opening a PR, run the relevant tests for your changes:

### API Endpoints

```bash
# Smoke test all x402-gated and free endpoints
npx tsx scripts/smoke-test.ts
```

### VPS / Deployment Checks

```bash
# Full deployment validation
./scripts/validate-deploy.sh
```

### Frontend

```bash
npm run build    # Catches type errors + build failures
npm run lint     # Catches style issues
```

### ML Pipeline

```bash
python -m py_compile ml/server.py    # Syntax validation
```

If you're adding new functionality, write a test that covers the happy path and at least one failure case. Keep tests focused and fast — nobody likes waiting for a 10-minute test suite on a 3-line fix.

---

## 👀 PR Review Process

Here's what happens after you open a PR:

1. **Automated CI** runs lint, type-check, build, and smoke tests — watch for red ❌
2. **Code review** from a maintainer — usually within 24-48h (we're based, not robots)
3. **Feedback round** — address comments, push updates to the same branch
4. **Approval + merge** — maintainer squash-merges after approval
5. **Deploy** — frontend auto-deploys to Vercel; server deploys via `./scripts/deploy.sh`

### PR Checklist

Before marking your PR as ready:

- [ ] CI passes (lint, type-check, build)
- [ ] No secrets or private keys in any committed files
- [ ] Code follows the style guide for the relevant layer
- [ ] Tests pass (or new tests added for new functionality)
- [ ] PR description explains WHAT changed and WHY
- [ ] Screenshots included for any UI changes
- [ ] Related issues referenced in PR description

---

## 📡 Connect With Us

Got questions? Ideas? Want to vibe about architecture decisions? Hit us up:

- **X (Twitter):** [@D0xedDev](https://x.com/D0xedDev)
- **Farcaster:** [@devio](https://farcaster.xyz/devio)
- **GitHub Issues:** Best place for bug reports and feature requests

Don't be shy — the D0xedDev community is welcoming, technical, and always down to talk about what we're building on Base. 🟦

---

## 🗂️ Key Docs

| Doc | What It Is |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Full system architecture with ASCII diagrams |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Canonical deployment guide (one-command to prod) |
| [SECURITY.md](SECURITY.md) | Responsible disclosure + security policy |
| [docs/ADK.md](docs/ADK.md) | Build your own agent in 10 minutes |
| [docs/PERSONA.md](docs/PERSONA.md) | Devio's character system + brand voice |

---

*Code. Culture. Base. LFG 🟦🚀*

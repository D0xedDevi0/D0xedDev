# 🔑 Secret Rotation Playbook

> Yo fam, secrets don't last forever. Rotate early, rotate often. Security is religion. 🟦🛡️

## Why Rotate?

Secrets leak. Team members change. Keys get compromised. Rotation limits blast radius.
Every secret in D0xedDev should be rotated on a schedule — and you need to know HOW without downtime.

## Rotation Schedule

| Secret | Rotation Frequency | Blast Radius if Leaked |
|--------|-------------------|----------------------|
| `CDP_JWT_API_KEY_SECRET` | Every 90 days | 🔴 CRITICAL — x402 payment auth |
| `ALCHEMY_API_KEY` | Every 90 days | 🟡 HIGH — RPC access, rate limits |
| `TRADING_WALLET_PRIVATE_KEY` | Only if compromised | 🔴 CRITICAL — direct fund access |
| `FLYWHEEL_WALLET_PRIVATE_KEY` | Only if compromised | 🔴 CRITICAL — direct fund access |
| `WALLET_PRIVATE_KEY` | Only if compromised | 🔴 CRITICAL — direct fund access |
| `X402_PAYMENT_ADDRESS` | Only if compromised | 🟡 HIGH — payment misdirection |
| `SECURITY_ADMIN_WALLET` / `TRUSTED_ADMIN_WALLET` | Only if compromised | 🔴 CRITICAL — admin access |
| `DATABASE_URL` | Every 90 days | 🔴 CRITICAL — full DB access |
| `SENTRY_AUTH_TOKEN` | Every 90 days | 🟡 HIGH — release publishing |
| `SENTRY_DSN_BACKEND` | Every 180 days | 🟢 LOW — error reporting |
| `SENTRY_DSN_FRONTEND` | Every 180 days | 🟢 LOW — error reporting |
| `TWITTER_API_KEY` / `TWITTER_API_SECRET` | Every 90 days | 🟡 HIGH — social impersonation |
| `TWITTER_ACCESS_TOKEN` / `TWITTER_ACCESS_SECRET` | Every 90 days | 🟡 HIGH — social impersonation |
| `TWITTER_BEARER_TOKEN` | Every 90 days | 🟡 HIGH — social impersonation |
| `FARCASTER_API_KEY` | Every 90 days | 🟡 HIGH — social impersonation |
| `OPENAI_API_KEY` | Every 90 days | 🟡 HIGH — LLM spend abuse |
| `ANTHROPIC_API_KEY` | Every 90 days | 🟡 HIGH — LLM spend abuse |
| `GROQ_API_KEY` | Every 90 days | 🟡 HIGH — LLM spend abuse |
| `TAVILY_API_KEY` | Every 90 days | 🟢 LOW — web search quota |
| `AGENT_SIGNING_KEY` | Every 90 days | 🟡 HIGH — agent impersonation |
| `MOLTBOOK_API_KEY` | Every 90 days | 🟡 HIGH — collaboration abuse |
| `PM2_SECRET_KEY` / `PM2_PUBLIC_KEY` | Every 90 days | 🟡 HIGH — process management |
| `BASESCAN_API_KEY` | Every 180 days | 🟢 LOW — contract verification |
| `REDIS_URL` | Every 90 days | 🟡 HIGH — cache poisoning |

## Step-by-Step Rotation Procedures

### CDP API Key (`CDP_JWT_API_KEY_NAME` + `CDP_JWT_API_KEY_SECRET`)

This is the most critical rotation — it controls x402 payment authentication on mainnet.

1. **Generate new key**: Go to https://portal.cdp.coinbase.com
2. **IMPORTANT**: Select **ECDSA P-256** (NOT Ed25519) when creating the key — the server validates this at startup and will reject non-EC keys
3. **Update `.env`**:
   - Set `CDP_JWT_API_KEY_NAME` to the new key name
   - Set `CDP_JWT_API_KEY_SECRET` to the new PEM-formatted private key
   - In `.env`, replace actual newlines with literal `\n`
4. **Restart the x402 server**: `pm2 restart x402-server`
5. **Verify**: Check server logs for `✅ CDP key type: EC (explicit)` message
6. **Test**: Hit `GET /debug/jwt` to verify JWT generation works
7. **Revoke old key**: Go back to CDP portal and delete the old API key
8. **Log rotation**: Record the rotation in your audit log

### Alchemy API Key (`ALCHEMY_API_KEY` + `BASE_RPC_URL`)

1. Go to https://dashboard.alchemy.com
2. Create a new API key for Base Mainnet
3. Update `ALCHEMY_API_KEY` and `BASE_RPC_URL` in `.env`
4. Restart all services: `pm2 restart all`
5. Verify: Check trading engine logs for successful RPC connections
6. Delete old key from Alchemy dashboard

### Trading Wallet Private Key (`TRADING_WALLET_PRIVATE_KEY`)

⚠️ **HIGH RISK ROTATION** — involves real funds.

1. Generate a new wallet (use a hardware wallet or secure key generation)
2. Transfer remaining ETH **and all tokens** from old wallet to new wallet
3. Update `TRADING_WALLET_PRIVATE_KEY` in `.env`
4. Restart trading engine: `pm2 restart devio-trading-engine`
5. Verify: Check trading engine startup banner shows new wallet address
6. **IMPORTANT**: Ensure old wallet has zero balance before discarding key
7. Update any onchain allowances or approvals pointing to old wallet

### Flywheel Wallet Private Key (`FLYWHEEL_WALLET_PRIVATE_KEY`)

⚠️ **HIGH RISK ROTATION** — controls DEVIO burn mechanism.

1. Generate a new wallet
2. Transfer any ETH/USDC balance from old flywheel wallet to new wallet
3. Update `FLYWHEEL_WALLET_PRIVATE_KEY` in `.env`
4. Restart flywheel process: `pm2 restart devio-flywheel`
5. Verify: Check flywheel logs for successful startup and correct wallet address
6. Update any onchain contract references to the old flywheel wallet address

### Database (`DATABASE_URL` / Prisma)

1. Create new PostgreSQL user with appropriate permissions (or rotate password for existing user)
2. Update `DATABASE_URL` in `.env`
3. Run `npx prisma migrate deploy` to verify connectivity
4. Restart all services: `pm2 restart all`
5. Verify: Check API health endpoint returns 200
6. Revoke old database user credentials

### Twitter / X API Keys (`TWITTER_API_KEY`, `TWITTER_API_SECRET`, `TWITTER_ACCESS_TOKEN`, `TWITTER_ACCESS_SECRET`, `TWITTER_BEARER_TOKEN`)

1. Go to https://developer.twitter.com → Your App → Keys and Tokens
2. Regenerate API Key & Secret, then regenerate Access Token & Secret
3. Update all five Twitter variables in `.env`
4. Restart social engine: `pm2 restart devio-social-engine`
5. Verify: Check social engine logs for successful auth
6. If `SOCIAL_DRY_RUN=true` is set, temporarily enable dry run during rotation to avoid unintended posts

### Farcaster API Key (`FARCASTER_API_KEY`)

1. Go to your Farcaster API provider (Neynar or configured `FARCASTER_API_PROVIDER`)
2. Rotate or regenerate the API key
3. Update `FARCASTER_API_KEY` in `.env`
4. Restart social engine: `pm2 restart devio-social-engine`
5. Verify: Check social engine logs for successful Farcaster auth

### OpenAI / Anthropic / Groq API Keys (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY`)

1. Go to the respective API dashboard (https://platform.openai.com, https://console.anthropic.com, https://console.groq.com)
2. Create a new API key
3. Update the respective variable in `.env`
4. Restart all services: `pm2 restart all`
5. Verify: Trigger an LLM-backed request and confirm it succeeds
6. Delete the old API key from the provider dashboard

### Agent Signing Key (`AGENT_SIGNING_KEY`)

This key signs agent collaboration requests for the OpenClaw bridge.

1. Generate a new signing key (e.g., new EOA private key)
2. Update `AGENT_SIGNING_KEY` in `.env`
3. Restart the x402 server: `pm2 restart x402-server`
4. Notify any connected OpenClaw hubs of the new signing identity
5. Verify: Check OpenClaw collaboration handshake succeeds

### Sentry DSN (`SENTRY_DSN_BACKEND`, `SENTRY_DSN_FRONTEND`, `NEXT_PUBLIC_SENTRY_DSN_FRONTEND`)

1. Go to https://sentry.io → Project Settings → Client Keys (DSN)
2. Create a new DSN (or use the "Rotate" option)
3. Update `SENTRY_DSN_BACKEND`, `SENTRY_DSN_FRONTEND`, and `NEXT_PUBLIC_SENTRY_DSN_FRONTEND` in `.env`
4. Restart all services
5. Verify: Trigger a test error and confirm it appears in Sentry
6. Revoke the old DSN

### Sentry Auth Token (`SENTRY_AUTH_TOKEN`)

1. Go to https://sentry.io → User Settings → Auth Tokens
2. Create a new token with appropriate scopes
3. Update `SENTRY_AUTH_TOKEN` in `.env` and in GitHub Actions secrets
4. Verify: Run a release deploy to confirm the token works
5. Revoke old token

### PM2 Keys (`PM2_SECRET_KEY`, `PM2_PUBLIC_KEY`)

1. Log in to https://app.pm2.io
2. Generate new keys for your bucket
3. Update `PM2_SECRET_KEY` and `PM2_PUBLIC_KEY` in `.env`
4. Restart PM2: `pm2 update`
5. Verify: Confirm the process appears connected in PM2 dashboard
6. Revoke old keys

### Redis URL (`REDIS_URL`)

1. Rotate the Redis auth credential via your Redis provider (Redis Cloud, Upstash, etc.)
2. Update `REDIS_URL` in `.env` with new credentials
3. Restart all services: `pm2 restart all`
4. Verify: Check rate-limiting middleware is functioning (attempt rapid requests)

### Basescan API Key (`BASESCAN_API_KEY`)

1. Go to https://basescan.org → API Keys
2. Create a new API key
3. Update `BASESCAN_API_KEY` in `.env`
4. Also update this key in `devio-contracts/hardhat.config.js` environment if used there directly
5. Verify: Run `npx hardhat verify --network base <contract_address>` to confirm

---

## Emergency Rotation (Suspected Compromise)

If you suspect ANY key has been compromised:

1. **IMMEDIATELY** activate trading kill-switch: set `TRADING_KILL_SWITCH=true` in `.env` and restart
2. **Rotate the compromised key** following the procedure above
3. **Check audit logs** for suspicious activity during the exposure window (`pm2 logs` + database audit table)
4. **Check wallet balances** for unauthorized transfers (trading wallet, flywheel wallet, admin wallet)
5. **Rotate ALL related keys** (if CDP key leaked, also rotate Alchemy and trading wallet)
6. **Review CORS / rate-limit logs** for unusual request patterns
7. **Post-mortem**: Document how the leak occurred and add prevention measures to this playbook

---

## Automation Ideas (Future)

- Cron job that checks key age and sends alerts when rotation is due
- Automated CDP key rotation via CDP API
- Vault integration (HashiCorp Vault) for centralized secret management
- GitHub Actions secret scanning alerts
- Key expiry tracking dashboard in the admin UI

---

## Environment Variable Validation

The server already validates critical env vars on startup via `devio-x402-server/lib/env-validator.js`.
After any rotation, always verify the server starts cleanly:

```bash
pm2 restart x402-server && pm2 logs x402-server --lines 20
```

Look for:
- `✅ CDP key type: EC (explicit)` — correct key format for ES256
- `🔑 CDP key loaded from environment variables`
- `✨ D0xedDev x402 Server`
- `🚀 D0xedDev x402 Server LIVE on port 4020`

---

Built with 🟦 by D0xedDev on Base L2 — Security is religion. 🛡️🦞

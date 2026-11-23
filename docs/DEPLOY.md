# 🚀 D0xedDev Agent Hub — Deployment Guide

<!-- STALE-DOC BANNER 2026-11-23 -->
> ⚠️ **STALE — DO NOT FOLLOW FOR PRODUCTION (flagged 2026-11-23).**
> This guide describes the retired **PM2** deploy path (`scripts/deploy.sh`,
> `ecosystem.config.js`). Production is the **docker + systemd-timer** path.
> **Authoritative doc: [`docs/deployment-architecture.md`](deployment-architecture.md).**
> The body is kept for PM2-era history until it is rewritten or deleted.

> **Yo fam, this is THE deployment doc 🟦** — the one place you need to go to get D0xedDev running in production. Whether you're spinning up fresh or pushing an update, follow this guide and you'll be live in minutes. LFG 🔥
>
> *Note: `docs/DEPLOYMENT.md` still exists as a legacy reference. This doc supersedes it.*

---

## 📋 Table of Contents

- [Prerequisites](#-prerequisites)
- [One-Command Deployment](#-one-command-deployment)
- [Full Go-Live Sequence](#-full-go-live-sequence)
- [Environment Setup](#-environment-setup)
- [Frontend Deployment (Vercel)](#-frontend-deployment-vercel)
- [API Server Deployment (VPS + PM2)](#-api-server-deployment-vps--pm2)
- [ML Server Deployment](#-ml-server-deployment)
- [Database Setup (Prisma)](#-database-setup-prisma)
- [Nginx + SSL Configuration](#-nginx--ssl-configuration)
- [PM2 Ecosystem Configuration](#-pm2-ecosystem-configuration)
- [Post-Deploy Validation](#-post-deploy-validation)
- [Rollback Procedures](#-rollback-procedures)
- [Monitoring & Health Checks](#-monitoring--health-checks)

---

## 🛠️ Prerequisites

Before you do anything, make sure you've got these on your VPS and local machine:

| Requirement | Version | Check |
|---|---|---|
| Node.js | 22+ | `node --version` |
| npm | 10+ | `npm --version` |
| Python | 3.10+ | `python3 --version` |
| PostgreSQL | 14+ | `psql --version` |
| PM2 | 5+ | `pm2 --version` |
| Nginx | latest | `nginx -v` |
| Git | 2.x | `git --version` |

```bash
# Quick prereq check
node --version && npm --version && python3 --version && pm2 --version && nginx -v
```

You also need:
- A **Vercel account** connected to GitHub (for frontend auto-deploys)
- A **PostgreSQL database** — either local on VPS or a managed service
- **Domain DNS** pointing to your VPS (`api.d0xeddev.com` → VPS IP)
- All required **environment variables** set up (see [Environment Setup](#-environment-setup))

---

## ⚡ One-Command Deployment

Got everything set up already? Just run this from the repo root on your VPS:

```bash
./scripts/deploy.sh
```

This script handles:
1. Pulling latest code from `main`
2. Installing dependencies (root + server)
3. Running Prisma migrations
4. Building Next.js (if applicable)
5. Restarting PM2 processes with zero-downtime reload
6. Running smoke tests to verify everything's up

> **First time?** Don't use this yet — read the full guide below first to get everything configured properly fr fr.

---

## 🟦 Full Go-Live Sequence

For a full fresh deployment from scratch, use the go-live script:

```bash
./scripts/go-live.sh
```

This runs the complete setup sequence:
1. Install all dependencies
2. Set up PostgreSQL + run Prisma migrations
3. Configure Nginx + SSL (Let's Encrypt)
4. Start all PM2 processes
5. Validate everything is working
6. Output a deployment summary

---

## 🔐 Environment Setup

All secrets and config go in `.env`. **Never commit this file.** ⚡

```bash
# Copy the template
cp .env.example .env

# Fill in your values
nano .env
```

### Required Environment Variables

```bash
# ============================================================
# API SERVER
# ============================================================
X402_SERVER_PORT=4020
NODE_ENV=production

# ============================================================
# DATABASE
# ============================================================
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE?schema=public

# ============================================================
# BLOCKCHAIN / BASE L2
# ============================================================
ALCHEMY_API_KEY=your_alchemy_api_key
BASE_RPC_URL=https://base-mainnet.g.alchemy.com/v2/YOUR_KEY

# Dedicated hot wallet signer material (NEVER your main wallet; set value only in host runtime env)
TRADING_WALLET_PRIVATE_KEY=<runtime-only-redacted>
TRADING_DRY_RUN=true
TRADING_KILL_SWITCH=true

# ============================================================
# COINBASE / x402
# ============================================================
CDP_API_KEY_NAME=your_cdp_key_name
CDP_API_KEY_PRIVATE_KEY=your_cdp_private_key
X402_RECIPIENT_WALLET=0x...

# ============================================================
# LLM PROVIDERS
# ============================================================
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
GROQ_API_KEY=gsk_...

# ============================================================
# SOCIAL ENGINE
# ============================================================
TWITTER_API_KEY=...
TWITTER_API_SECRET=...
TWITTER_ACCESS_TOKEN=...
TWITTER_ACCESS_TOKEN_SECRET=...
TWITTER_BEARER_TOKEN=...

# ============================================================
# MONITORING
# ============================================================
SENTRY_DSN=https://...@sentry.io/...
SENTRY_AUTH_TOKEN=...

# ============================================================
# RATE LIMITING
# ============================================================
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=100
```

### Pre-Deploy Env Check

Before every deployment, run this to make sure all required vars are set:

```bash
./scripts/env-check.sh
npm run trading:live:readiness
```

For final live-trading prep, make the readiness bridge strict so deploy validation fails unless the redacted report says `overallReady=true`:

```bash
TRADING_READINESS_REQUIRED=true ./scripts/env-check.sh
```

`npm run trading:live:readiness` is non-mutating: it prints redacted blocker status for kill-switch, exact Cody+Scott approval, signer presence, wallet isolation, Base RPC/x402 env, and launch risk caps. It does **not** print signer values or submit transactions.

If it exits with errors, fix the missing vars before deploying. Scott's guardrail #1: **never deploy with missing secrets.** 🔒

---

## 🌐 Frontend Deployment (Vercel)

The frontend auto-deploys to Vercel on every push to `main`. Zero manual steps needed after initial setup.

### Initial Vercel Setup

**Option A: Vercel Dashboard (Recommended)**

1. Go to [vercel.com/new](https://vercel.com/new)
2. Import the GitHub repo (`D0xedDevi0/D0XEDDEV`)
3. Configure:
   - **Framework:** Next.js
   - **Root Directory:** `./`
   - **Build Command:** `npm run build`
4. Add environment variables:
   - `NEXT_PUBLIC_API_URL` = `https://api.d0xeddev.com`
   - Any other `NEXT_PUBLIC_*` vars you need
5. Add custom domain: `d0xeddev.com` (configure DNS as below)

**DNS Configuration (for d0xeddev.com)**

In your DNS provider (Hostinger), set:
```
A     @    76.76.21.21   (Vercel IP — confirm in Vercel dashboard)
CNAME www  cname.vercel-dns.com
```

Vercel handles SSL automatically via Let's Encrypt. 🔐

**Option B: Vercel CLI**

```bash
npm install -g vercel
vercel login
vercel --prod
```

### Manual Frontend Build (VPS, if needed)

```bash
# From repo root
npm ci
npm run build
```

---

## 🖥️ API Server Deployment (VPS + PM2)

### First-Time VPS Setup

```bash
# 1. SSH into your VPS
ssh root@YOUR_VPS_IP

# 2. Install Node.js 22+
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs

# 3. Install PM2 globally
npm install -g pm2

# 4. Install Python 3.11+
apt install -y python3.11 python3-pip python3-venv

# 5. Clone the repo
git clone https://github.com/D0xedDevi0/D0XEDDEV.git
cd D0XEDDEV

# 6. Install dependencies
npm ci
cd devio-x402-server && npm ci && cd ..

# 7. Set up .env
cp .env.example .env
nano .env   # Fill in all values

# 8. Run Prisma migrations
cd devio-x402-server && npx prisma migrate deploy && cd ..

# 9. Start PM2 processes
pm2 start ecosystem.config.js

# 10. Save PM2 process list (auto-restart on reboot)
pm2 save
pm2 startup  # Follow the printed command
```

### Updating the Server

```bash
# Pull latest code
git pull origin main

# Install any new dependencies
npm ci
cd devio-x402-server && npm ci && cd ..

# Run any new migrations
cd devio-x402-server && npx prisma migrate deploy && cd ..

# Reload PM2 with zero downtime
pm2 reload ecosystem.config.js

# Verify everything's running
pm2 status
```

---

## 🧠 ML Server Deployment

The ML inference pipeline runs as two PM2 processes:

| Process | Port | What it does |
|---|---|---|
| `ml-server` | 5001 | Flask scam detection API (scikit-learn) |
| `devio-ml-inference` | 5050 | TypeScript bridge for direct ML calls |

### Setup

```bash
# Install Python dependencies
pip3 install -r ml/requirements.txt

# (Optional) Train the initial model if model.joblib doesn't exist
npx tsx ml/scripts/train-model.ts

# PM2 handles starting the servers — they're in ecosystem.config.js
pm2 start ecosystem.config.js --only ml-server,devio-ml-inference

# Verify
curl http://localhost:5001/health
curl http://localhost:5050/health
```

### Nightly Cron Jobs

PM2 also manages the nightly ML pipeline jobs:
- **`ml-data-pipeline`** — runs at 1 AM, collects new training data from Basescan
- **`ml-retrain`** — runs at 2 AM, retrains the model on fresh data

These are defined in `ecosystem.config.js` and auto-start with `pm2 start ecosystem.config.js`.

---

## 🗄️ Database Setup (Prisma)

### Initial Database Setup

```bash
# Create the database
createdb d0xeddev_production

# Run all migrations
cd devio-x402-server
npx prisma migrate deploy

# Verify schema is correct
npx prisma db pull
```

### Running Migrations (After Schema Changes)

```bash
cd devio-x402-server

# In development — creates and runs a new migration
npx prisma migrate dev --name your_migration_name

# In production — runs all pending migrations
npx prisma migrate deploy
```

### Database Backup

```bash
# Backup
pg_dump d0xeddev_production > backup_$(date +%Y%m%d_%H%M%S).sql

# Restore
psql d0xeddev_production < backup_YYYYMMDD_HHMMSS.sql
```

---

## 🔒 Nginx + SSL Configuration

Nginx sits in front of the API server, handles SSL termination, and routes traffic correctly.

### Install Nginx + Certbot

```bash
apt install -y nginx certbot python3-certbot-nginx
```

### Nginx Config

Create `/etc/nginx/sites-available/api.d0xeddev.com`:

```nginx
server {
    server_name api.d0xeddev.com;

    location / {
        proxy_pass http://localhost:4020;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 60s;
    }

    # Let Certbot handle the SSL block below
}
```

```bash
# Enable the site
ln -s /etc/nginx/sites-available/api.d0xeddev.com /etc/nginx/sites-enabled/
nginx -t  # Test config

# Get SSL certificate
certbot --nginx -d api.d0xeddev.com

# Auto-renewal check
certbot renew --dry-run
```

### DNS for API Subdomain

In your DNS provider:
```
A  api  YOUR_VPS_IP
```

---

## ⚙️ PM2 Ecosystem Configuration

All processes are defined in `ecosystem.config.js` at the repo root.

### Process Summary

| Name | Script | Port | Schedule |
|---|---|---|---|
| `x402-server` | `devio-x402-server/index.js` | 4020 | Always on |
| `ml-server` | `ml/server.py` | 5001 | Always on |
| `devio-ml-inference` | `python3 -m ml.inference.predict` | 5050 | Always on |
| `ml-data-pipeline` | ETL pipeline | - | Cron: 1 AM |
| `ml-retrain` | Retrain pipeline | - | Cron: 2 AM |
| `batch-payout-job` | Commission payouts | - | Cron: daily |
| `anchor-handoff` | Chain anchoring | - | Event-driven |

### Common PM2 Commands

```bash
pm2 status                          # View all process statuses
pm2 logs x402-server                # Tail server logs
pm2 logs ml-server                  # Tail ML server logs
pm2 reload ecosystem.config.js      # Zero-downtime reload all
pm2 restart x402-server             # Hard restart one process
pm2 stop all                        # Stop everything
pm2 start ecosystem.config.js       # Start everything
pm2 monit                           # Live process monitor
```

---

## ✅ Post-Deploy Validation

After any deployment, run the validation script:

```bash
./scripts/validate-deploy.sh
```

This checks:
- All PM2 processes are running and healthy
- API health endpoint responds (`/health`)
- Database connection is live
- ML inference endpoints respond
- x402 payment middleware is active
- SSL certificate is valid and not expiring soon

### Manual Health Checks

```bash
# API server health
curl https://api.d0xeddev.com/health

# ML server health
curl http://localhost:5001/health

# PM2 status overview
pm2 status

# Check error logs for issues
pm2 logs --err --lines 50
```

---

## 🔄 Rollback Procedures

If a deployment breaks something, here's how to roll back fast ⚡

### Code Rollback

```bash
# Find the last working commit
git log --oneline -10

# Roll back to it
git checkout <commit-sha>

# Reinstall deps + restart
npm ci
cd devio-x402-server && npm ci && cd ..
pm2 reload ecosystem.config.js
```

### Database Rollback

```bash
# Roll back the last migration
cd devio-x402-server
npx prisma migrate resolve --rolled-back <migration-name>

# Restore from backup if needed
psql d0xeddev_production < backup_YYYYMMDD_HHMMSS.sql
```

### PM2 Rollback

PM2 keeps a history of deployments if configured. For quick process restarts:

```bash
# If new code is bad, revert and reload
git stash  # or git checkout
pm2 reload ecosystem.config.js
```

---

## 📊 Monitoring & Health Checks

### Sentry

Sentry is configured for both frontend (Vercel) and backend (VPS). Check your Sentry dashboard for:
- Error rates and new issues
- Performance bottlenecks
- Payment failure events

### PM2 Monitoring

```bash
pm2 monit   # Real-time CPU, memory, logs
pm2 status  # Process table with restart counts
```

### Server Resource Check

```bash
# Quick resource overview
htop

# Disk usage
df -h

# Check API logs
pm2 logs x402-server --lines 100

# Check for x402 payment errors
pm2 logs x402-server --err --lines 50
```

### Wallet Balance Check

```bash
# Check trading/flywheel wallet balances
npx tsx scripts/check-wallet-balance.ts
```

---

## 🔗 Related Docs

| Doc | What It Covers |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Full system architecture + data flows |
| [PM2_ECOSYSTEM.md](PM2_ECOSYSTEM.md) | Detailed PM2 process documentation |
| [MONITORING.md](MONITORING.md) | Sentry + PM2 monitoring setup |
| [SECURITY.md](../SECURITY.md) | Security policy and reporting |
| [CHAIN_ANCHORING.md](CHAIN_ANCHORING.md) | On-chain task anchoring details |

---

*Code. Culture. Base. 🟦🚀*

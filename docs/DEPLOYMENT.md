# D0xedDev Agent Hub - Deployment Guide

<!-- STALE-DOC BANNER 2026-11-23 -->
> ⚠️ **STALE — PM2-ERA (flagged 2026-11-23).** The headline split is still
> right (Vercel frontend + VPS API), but the mechanics below are the retired
> PM2 model. Production is **docker + the `d0xeddev-auto-deploy.timer` path**.
> **Authoritative doc: [`docs/deployment-architecture.md`](deployment-architecture.md).**

**Hybrid Deployment: Frontend on Vercel + API on VPS**

---

## 🌐 Domain Configuration

**Domains Owned:**
- D0xedDev.com (primary)
- D0xedDev.xyz
- D0xeddev.cloud
- D0xedDev.fun

**Target Setup:**
- `D0xedDev.com` → Vercel (Next.js frontend)
- `api.d0xeddev.com` → VPS (x402 payment server)

---

## 📦 Part 1: Deploy Frontend to Vercel

### Prerequisites
- GitHub account
- Vercel account (free tier is fine)
- Git repository pushed to GitHub

### Steps

#### 1. Push Code to GitHub

If not already done:

```bash
# Initialize git (already done)
git remote add origin https://github.com/YOUR_USERNAME/d0xeddev-workspace.git
git branch -M main
git push -u origin main
```

#### 2. Deploy to Vercel

**Option A: Via Vercel Dashboard (Recommended)**

1. Go to https://vercel.com/new
2. Import your GitHub repository
3. Configure project:
   - **Framework Preset:** Next.js
   - **Root Directory:** `./`
   - **Build Command:** `npm run build`
   - **Output Directory:** `.next`
   
4. Add Environment Variable:
   - **Key:** `NEXT_PUBLIC_API_URL`
   - **Value:** `https://api.d0xeddev.com`

5. Click "Deploy"

**Option B: Via Vercel CLI**

```bash
npm install -g vercel
vercel login
vercel --prod
```

#### 3. Add Custom Domain in Vercel

1. In Vercel Dashboard → Project Settings → Domains
2. Add `d0xeddev.com`
3. Add `www.d0xeddev.com` (optional)
4. Vercel will provide DNS records

#### 4. Configure DNS at Hostinger

In Hostinger DNS Management for D0xedDev.com:

**For root domain (d0xeddev.com):**
- Type: `A`
- Name: `@`
- Value: `76.76.21.21` (Vercel IP - check Vercel dashboard for current IP)

**For www subdomain:**
- Type: `CNAME`
- Name: `www`
- Value: `cname.vercel-dns.com`

**Vercel will handle SSL automatically!**

---

## 🔧 Part 2: Deploy x402 API Server on VPS

### Prerequisites
- Hostinger VPS access (SSH)
- Node.js 22+ installed
- PM2 for process management

### Steps

#### 1. SSH into VPS

```bash
ssh your-username@your-vps-ip
```

#### 2. Install PM2 (if not installed)

```bash
npm install -g pm2
```

#### 3. Start All Services with PM2 Ecosystem File

```bash
cd /data/.openclaw/workspace
pm2 start ecosystem.config.js
pm2 save
pm2 startup  # Enable auto-restart on reboot
```

This starts both the **x402-server** (Node.js) and the **ml-server** (Python) with
auto-restart, resource limits, and unified logging. See
[`docs/PM2_ECOSYSTEM.md`](PM2_ECOSYSTEM.md) for the full operations guide.

> **Legacy (single process only):**
> ```bash
> pm2 start "npx tsx skills/x402-server/scripts/start-server.ts" --name x402-server
> ```

#### 4. Configure Nginx Reverse Proxy

Create Nginx config: `/etc/nginx/sites-available/api.d0xeddev.com`

```nginx
server {
    listen 80;
    server_name api.d0xeddev.com;

    location / {
        proxy_pass http://localhost:4020;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Enable the site:

```bash
sudo ln -s /etc/nginx/sites-available/api.d0xeddev.com /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

#### 5. Set Up SSL with Let's Encrypt

```bash
sudo apt update
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d api.d0xeddev.com
```

Follow prompts. Certbot will auto-renew SSL.

#### 6. Configure DNS for API Subdomain

In Hostinger DNS Management for D0xedDev.com:

- Type: `A`
- Name: `api`
- Value: `YOUR_VPS_IP_ADDRESS`
- TTL: `3600`

---

## 🧪 Testing

### Test Frontend (Vercel)

```bash
curl https://d0xeddev.com
```

Should return the Agent Hub homepage.

### Test API (VPS)

```bash
curl https://api.d0xeddev.com/health
```

Should return: `{"status":"ok","uptime":...,"auth":"JWT/ECDSA"}`

### Test x402 Payment Endpoints

```bash
curl https://api.d0xeddev.com/api/hub-data
```

Should return 402 Payment Required with x402 payment details.

---

## 🔄 Updates & Redeployment

### Update Frontend (Vercel)

Vercel auto-deploys on git push:

```bash
git add .
git commit -m "Update frontend"
git push origin main
```

Vercel will rebuild and deploy automatically.

### Update API Server (VPS)

```bash
cd /data/.openclaw/workspace
git pull origin main
npm install
pm2 reload ecosystem.config.js --env production
```

---

## 🔐 Security Checklist

- [x] SSL enabled on both domains (Let's Encrypt)
- [x] Firewall configured (UFW)
- [x] Rate limiting on Nginx (see [`docs/RATE_LIMITING.md`](RATE_LIMITING.md) and `nginx/` directory)
- [x] Environment variables secured (.env not in git)
- [x] PM2 running as non-root user
- [ ] Monitoring set up (optional: PM2 Plus, Sentry)

---

## 📊 Monitoring

### Check All Services Status

```bash
pm2 status
pm2 logs x402-server
pm2 logs ml-server
```

See [`docs/PM2_ECOSYSTEM.md`](PM2_ECOSYSTEM.md) for the full PM2 operations guide,
including log file locations, health checks, and scaling instructions.

### Check x402 Server Status (legacy)

```bash
sudo tail -f /var/log/nginx/access.log
sudo tail -f /var/log/nginx/error.log
```

### Check SSL Renewal

```bash
sudo certbot renew --dry-run
```

---

## 🌍 Other Domains (Future Use)

You can later deploy to:
- `D0xedDev.xyz` - Experimental features
- `d0xeddev.cloud` - API docs, developer portal
- `D0xedDev.fun` - Community playground, memes

Just repeat the Vercel custom domain setup for each!

---

## 🚀 Next Steps

After deployment:
1. Test all endpoints
2. Share D0xedDev.com with the community
3. Monitor traffic and payments
4. Add analytics (Vercel Analytics, Google Analytics)
5. Set up error tracking (Sentry)
6. Add more agent features!

---

**Built with 🟦 by D0xedDev on Base**

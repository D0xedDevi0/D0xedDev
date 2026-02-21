# Nginx Rate Limiting — D0xedDev API

**Phase 8.1: Protecting free and premium endpoints from traffic abuse**

---

## Overview

The D0xedDev API (`api.d0xeddev.com`) uses Nginx rate limiting to defend against:

- DDoS / traffic flooding on free public endpoints
- Brute-force payment circumvention attempts on premium (x402-gated) endpoints
- Admin endpoint abuse

Rate limiting is enforced **at the Nginx layer** before requests ever reach the Express server, meaning zero Node.js overhead for rejected requests.

---

## Rate Limit Tiers

| Zone              | Endpoints                                                                 | Rate        | Burst |
|-------------------|---------------------------------------------------------------------------|-------------|-------|
| `free_endpoints`  | `/`, `/health`, `/api/trading/stats`, `/api/agents`, `/api/tasks/count`, `/api/revenue` | 50 req/min  | 5–10  |
| `premium_endpoints` | `/api/trading/positions`, `/api/trading/signals`, `/api/agents/:id`, `/api/tasks`, `/api/scam-score` | 10 req/min  | 3     |
| `admin_endpoints` | `/admin`                                                                  | 5 req/min   | 2     |

When the rate is exceeded the client receives:
- **HTTP 429 Too Many Requests**
- `Retry-After: 60` header

---

## Configuration Files

The Nginx config templates live in the repository under `nginx/`:

```
nginx/
├── nginx.conf                        # Rate-limit zone definitions (add to http block)
└── sites-available/
    └── api.d0xeddev.com              # Full server block with location-level rate limits
```

---

## Deployment

### 1. Add rate-limit zones to `/etc/nginx/nginx.conf`

Open `/etc/nginx/nginx.conf` and add the following **inside the `http { }` block**, before the `include` directives:

```nginx
# Rate-Limiting Zones
limit_req_zone $binary_remote_addr zone=free_endpoints:10m    rate=50r/m;
limit_req_zone $binary_remote_addr zone=premium_endpoints:10m rate=10r/m;
limit_req_zone $binary_remote_addr zone=admin_endpoints:10m   rate=5r/m;

limit_req_status 429;
```

Or copy from the repo template:

```bash
sudo cp nginx/nginx.conf /etc/nginx/snippets/rate-limiting.conf
# Then add: include /etc/nginx/snippets/rate-limiting.conf;
# inside the http block of /etc/nginx/nginx.conf
```

### 2. Deploy the server block

```bash
sudo cp nginx/sites-available/api.d0xeddev.com /etc/nginx/sites-available/api.d0xeddev.com
sudo ln -sf /etc/nginx/sites-available/api.d0xeddev.com /etc/nginx/sites-enabled/api.d0xeddev.com
```

### 3. Test and reload Nginx

```bash
sudo nginx -t          # Validate config — must say "syntax is ok"
sudo systemctl reload nginx
```

Nginx reloads config **without dropping connections** (zero-downtime reload).

---

## Testing

Use the provided test script to verify rate limiting is working correctly:

```bash
chmod +x scripts/test-rate-limits.sh
./scripts/test-rate-limits.sh https://api.d0xeddev.com
```

The script will:
1. Confirm free endpoints serve 200 within the 50 req/min limit
2. Confirm the 61st request in the same minute window returns 429 (50 base rate + burst=10)
3. Confirm premium endpoints return 429 after 10 req/min (13+ with burst=3)
4. Verify `Retry-After` header is present on 429 responses

You can also test manually with `curl` in a loop:

```bash
# Spam the health endpoint — expect 429 after ~60 requests (50 base + burst=5)
for i in $(seq 1 70); do
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" https://api.d0xeddev.com/health)
  echo "Request $i: HTTP $STATUS"
done
```

Or with Apache Bench:

```bash
# 60 requests, 5 concurrent — expect some 429s
ab -n 60 -c 5 https://api.d0xeddev.com/health
```

---

## Monitoring

### Watch for rate-limit violations in real time

```bash
sudo tail -f /var/log/nginx/api.d0xeddev.com.error.log | grep limiting
```

Nginx logs violations like:
```
2026/02/21 01:00:00 [error] 1234#0: *42 limiting requests, excess: 10.500 by zone "free_endpoints", ...
```

### Count violations in the last hour

```bash
sudo grep "limiting requests" /var/log/nginx/api.d0xeddev.com.error.log \
  | awk -v d="$(date -d '1 hour ago' '+%Y/%m/%d %H')" '$0 ~ d' \
  | wc -l
```

---

## Security Checklist

- [x] Rate limiting zones defined in `nginx.conf`
- [x] Free endpoints allow 50 req/min — burst=10
- [x] Premium endpoints allow 10 req/min — burst=3
- [x] Admin endpoints allow 5 req/min — burst=2
- [x] HTTP 429 returned (not 503) when limit exceeded
- [x] `Retry-After: 60` header on all 429 responses
- [x] Config version-controlled in `nginx/` directory
- [x] Zero-downtime reload with `systemctl reload nginx`
- [ ] Automated monitoring/alerting on spike in 429s (optional)
- [ ] Whitelist CDN/load-balancer IPs if behind Cloudflare (optional)

---

## Nginx Reload Procedure (Zero Downtime)

```bash
# Always test before reloading
sudo nginx -t

# Reload (sends SIGHUP, drains existing connections gracefully)
sudo systemctl reload nginx

# Verify Nginx is still running
sudo systemctl status nginx
```

**Note:** `reload` ≠ `restart`. Reload applies the new config while keeping existing connections alive. Always use `reload` in production.

---

## Reference

- [Nginx `ngx_http_limit_req_module`](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html)
- [RFC 6585 §4 — 429 Too Many Requests](https://datatracker.ietf.org/doc/html/rfc6585#section-4)
- Deployment guide: [`docs/DEPLOYMENT.md`](DEPLOYMENT.md)

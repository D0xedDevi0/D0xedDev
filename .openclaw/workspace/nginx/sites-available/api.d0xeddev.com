# /etc/nginx/sites-available/api.d0xeddev.com
# D0xedDev x402 API — Nginx server block with rate limiting
#
# Prerequisites:
#   - Rate-limit zones defined in /etc/nginx/nginx.conf (see nginx/nginx.conf)
#   - SSL certificate issued by Certbot / Let's Encrypt
#   - x402 Express server running on localhost:4020

server {
    listen 80;
    server_name api.d0xeddev.com;
    # Redirect all HTTP → HTTPS
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name api.d0xeddev.com;

    # --- SSL (managed by Certbot) ---
    ssl_certificate     /etc/letsencrypt/live/api.d0xeddev.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.d0xeddev.com/privkey.pem;
    include             /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam         /etc/letsencrypt/ssl-dhparams.pem;

    # --- Logging ---
    access_log /var/log/nginx/api.d0xeddev.com.access.log;
    error_log  /var/log/nginx/api.d0xeddev.com.error.log warn;

    # --- Common proxy headers ---
    proxy_http_version 1.1;
    proxy_set_header Upgrade    $http_upgrade;
    proxy_set_header Connection 'upgrade';
    proxy_set_header Host       $host;
    proxy_cache_bypass          $http_upgrade;
    proxy_set_header X-Real-IP          $remote_addr;
    proxy_set_header X-Forwarded-For    $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto  $scheme;

    # -----------------------------------------------------------------------
    # FREE ENDPOINTS — 50 req/min per IP
    # burst=10  : absorbs short bursts up to 10 req above the rate
    # nodelay   : process burst requests immediately (no queueing delay)
    # -----------------------------------------------------------------------

    # Root / catch-all
    location / {
        limit_req zone=free_endpoints burst=10 nodelay;
        add_header Retry-After 60 always;
        proxy_pass http://localhost:4020;
    }

    # Health check
    location = /health {
        limit_req zone=free_endpoints burst=5 nodelay;
        add_header Retry-After 60 always;
        proxy_pass http://localhost:4020;
    }

    # Trading stats (public summary)
    location = /api/trading/stats {
        limit_req zone=free_endpoints burst=10 nodelay;
        add_header Retry-After 60 always;
        proxy_pass http://localhost:4020;
    }

    # Public agent list
    location = /api/agents {
        limit_req zone=free_endpoints burst=10 nodelay;
        add_header Retry-After 60 always;
        proxy_pass http://localhost:4020;
    }

    # Task count
    location = /api/tasks/count {
        limit_req zone=free_endpoints burst=10 nodelay;
        add_header Retry-After 60 always;
        proxy_pass http://localhost:4020;
    }

    # Revenue summary
    location = /api/revenue {
        limit_req zone=free_endpoints burst=5 nodelay;
        add_header Retry-After 60 always;
        proxy_pass http://localhost:4020;
    }

    # -----------------------------------------------------------------------
    # PREMIUM ENDPOINTS (x402-gated) — 10 req/min per IP
    # burst=3  : small burst window to accommodate payment retries
    # nodelay  : no queue delay; excess requests fail immediately with 429
    # -----------------------------------------------------------------------

    # Trading positions
    location = /api/trading/positions {
        limit_req zone=premium_endpoints burst=3 nodelay;
        add_header Retry-After 60 always;
        proxy_pass http://localhost:4020;
    }

    # Trading signals
    location = /api/trading/signals {
        limit_req zone=premium_endpoints burst=3 nodelay;
        add_header Retry-After 60 always;
        proxy_pass http://localhost:4020;
    }

    # Agent detail (x402-gated)
    location ~ ^/api/agents/.+ {
        limit_req zone=premium_endpoints burst=3 nodelay;
        add_header Retry-After 60 always;
        proxy_pass http://localhost:4020;
    }

    # Task list (x402-gated)
    location = /api/tasks {
        limit_req zone=premium_endpoints burst=3 nodelay;
        add_header Retry-After 60 always;
        proxy_pass http://localhost:4020;
    }

    # Scam score
    location = /api/scam-score {
        limit_req zone=premium_endpoints burst=3 nodelay;
        add_header Retry-After 60 always;
        proxy_pass http://localhost:4020;
    }

    # -----------------------------------------------------------------------
    # ADMIN ENDPOINTS — 5 req/min per IP (ultra-strict)
    # burst=2  : minimal tolerance
    # -----------------------------------------------------------------------

    location /admin {
        limit_req zone=admin_endpoints burst=2 nodelay;
        add_header Retry-After 60 always;
        proxy_pass http://localhost:4020;
    }
}

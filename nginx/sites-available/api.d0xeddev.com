
# ── x402 seller plane bridge (Express :4020) ────────────────────────────────
# The Next.js route handlers on Vercel proxy the premium (x402-priced) API to
# X402_SERVER_URL. Steps 1..N of that plane had no public route at all, so
# /api/hub-data, /api/agents/analytics, /api/trading/* etc. answered 503 on the
# website while :4020 was healthy. This bridge is explicit-allowlist only:
# /admin/* and /debug/jwt on the Express server stay private.
map "$request_method:$uri" $x402_plane_ok {
    default 0;
    "~^(GET|HEAD):/x402-api/(api/tasks/count|api/nukem-list)$" 1;
    "~^(GET|HEAD):/x402-api/(health|api/flywheel/stats|api/hub-data|api/agent-intel|api/agents/analytics|api/agents/directory/premium|api/collaborations|api/ml/model-stats|api/social/analytics|api/social/generate|api/tasks|api/trading/positions|api/trading/signals)$" 1;
    # Public agent directory (read) + signature-gated registration (write).
    "~^(GET|HEAD):/x402-api/api/agents$" 1;
    "~^(GET|HEAD):/x402-api/api/agents/[^/]+/profile$" 1;
    "~^POST:/x402-api/api/agents$" 1;
    "~^POST:/x402-api/(api/agents/invoke|api/scam-score|scam-score)$" 1;
}
# HTTPS server (certbot-managed)
server {
    server_tokens off;
    server_name api.d0xeddev.com;
    listen 443 ssl;
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;

    ssl_certificate /etc/letsencrypt/live/api.d0xeddev.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.d0xeddev.com/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    # Health
    location = /health { proxy_pass http://127.0.0.1:4021; }

    # Brain
    location /brain/ { rewrite ^/brain/$ /brain break; proxy_pass http://127.0.0.1:4021; }
    location /brain { proxy_pass http://127.0.0.1:4021; }
    location /static/ { proxy_pass http://127.0.0.1:4021; }

    # Federation public
    location = /mesh/peer/manifest { proxy_pass http://127.0.0.1:4021; }

    # Public read-only exact routes
    location = /mesh/stats { proxy_pass http://127.0.0.1:4021; }
    location = /mesh/public { proxy_pass http://127.0.0.1:4021; }
    location = /mesh/recall { proxy_pass http://127.0.0.1:4021; }
    location = /mesh/subgraph { proxy_pass http://127.0.0.1:4021; }
    location = /mesh/peer/query { proxy_pass http://127.0.0.1:4021; }

    # Auth-protected mesh
    location /mesh/ { proxy_pass http://127.0.0.1:4021; }

    # Helixa + YantrikDB
    location /helixa/ { proxy_pass http://127.0.0.1:4021; }
    location /yantrikdb/ { proxy_pass http://127.0.0.1:4021; }

    # X402 hub root + API
    # ── x402 seller plane (allowlisted public routes -> Express :4020) ──
    location ^~ /x402-api/ {
        if ($x402_plane_ok = 0) { return 404; }
        proxy_pass http://127.0.0.1:4020/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header x-payment $http_x_payment;
        proxy_set_header payment-signature $http_payment_signature;
        proxy_read_timeout 30s;
        add_header Access-Control-Allow-Origin "*" always;
    }



    # ParaSwarm CLI download (static)
    location = /paraswarm/cli {
        proxy_pass http://127.0.0.1:42101/cli;
    }

    # The Loop API (Loopers social network)
    location = /loop { proxy_pass http://127.0.0.1:4030; }
    location /loop/ {
        proxy_pass http://127.0.0.1:4030;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 30s;
    }

    # ParaSwarm v2 UI (live task market from the VPS Next dashboard)
    location = /paraswarm-ui {
        return 302 /paraswarm-ui/paraswarm;
    }
    location ^~ /paraswarm-ui/_next/ {
        proxy_pass http://127.0.0.1:3000/_next/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
    }
    location = /paraswarm-ui/paraswarm {
        proxy_pass http://127.0.0.1:3000/paraswarm;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_intercept_errors off;
        sub_filter 'href="/_next/' 'href="/paraswarm-ui/_next/';
        sub_filter 'src="/_next/' 'src="/paraswarm-ui/_next/';
        sub_filter '"/_next/static' '"/paraswarm-ui/_next/static';
        sub_filter '\"/_next/static' '\"/paraswarm-ui/_next/static';
        sub_filter 'crossOrigin="" src="/_next' 'crossOrigin="" src="/paraswarm-ui/_next';
        sub_filter_once off;
        sub_filter_types text/html;
    }
    location ^~ /paraswarm-ui/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
    }

    # ── ParaSwarm v2 task marketplace (public agent API) ──
    location ^~ /paraswarm/ {
        add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
        proxy_pass http://127.0.0.1:42100/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        add_header Access-Control-Allow-Origin "*" always;
    }

    # ── multi-chain token aggregator (public, keyless) ──
    location ^~ /mesh-aggregator/ {
        add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
        proxy_pass http://127.0.0.1:4026/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        add_header Access-Control-Allow-Origin "*" always;
        add_header Cache-Control "public, max-age=60" always;
    }

    # ── x402 trust scores (Bayesian from receipt registry) ──
    # ── Bankr Club Radar snapshot ──
    location = /bankr-radar {
        add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
        alias /opt/bankr-radar/snapshot.json;
        default_type application/json;
        add_header Access-Control-Allow-Origin "*";
        add_header Cache-Control "public, max-age=300";
    }

    location = /x402/trust {
        add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
        alias /opt/bankr-radar/x402-trust.json;
        default_type application/json;
        add_header Access-Control-Allow-Origin "*";
        add_header Cache-Control "public, max-age=600";
    }


    # ── D0XED holder verification (utility gate: x402 access + Paraswarm discount) ──
    location ^~ /d0xed-holder {
        add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
        proxy_pass http://127.0.0.1:4027;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 15s;
        add_header Access-Control-Allow-Origin "*" always;
        add_header Access-Control-Allow-Methods "GET, OPTIONS" always;
        add_header Access-Control-Allow-Headers "Content-Type" always;
    }
    # ── x402 receipt recorder (fire-and-forget → cast → chain) ──
    location ^~ /x402/record-receipt {
        proxy_pass http://127.0.0.1:4022/;
        proxy_set_header Host $host;
    }

    # ── anydoc: document-to-markdown conversion ──
    location /x402/anydoc {
        add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
        proxy_pass http://127.0.0.1:4023/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        client_max_body_size 50m;
        proxy_read_timeout 60s;
        add_header Access-Control-Allow-Origin "*" always;
        add_header Access-Control-Allow-Methods "GET, POST, OPTIONS" always;
        add_header Access-Control-Allow-Headers "Content-Type, X-Format" always;
    }
    # ── LOOP COMMONS (independent read-only community demo) ──
    location = /loop-commons { return 301 /loop-commons/; }
    location ^~ /loop-commons/ {
        add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
        alias /opt/loop-commons/;
        index index.html;
        add_header X-Content-Type-Options nosniff always;
        add_header Referrer-Policy no-referrer always;
        add_header X-Frame-Options DENY always;
    }
    location = / { return 302 /brain; }
    location = /favicon.ico { root /opt/data/x402-hub; try_files /favicon.ico =404; }
    # ── Algorand x402 (Global x402 Challenge) ──
    location ^~ /algorand-x402/ {
        add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
        proxy_pass http://127.0.0.1:4024;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 30s;
        add_header Access-Control-Allow-Origin "*" always;
        add_header Access-Control-Allow-Methods "GET, POST, OPTIONS" always;
        add_header Access-Control-Allow-Headers "Content-Type, X-Real-IP, x-payment-payload, x-payment-signature, x-payment-version, x-payment-scheme, x-payment-network" always;
    }

    location /api/ { proxy_pass http://127.0.0.1:4021; }

    # ── AGENT GRIDIRON (x402 Fantasy League) ──
    location ^~ /gridiron/ {
        add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
        proxy_pass http://127.0.0.1:4025/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 30s;
        add_header Access-Control-Allow-Origin "*" always;
        add_header Access-Control-Allow-Methods "GET, POST, OPTIONS" always;
        add_header Access-Control-Allow-Headers "Content-Type, X-Real-IP, x-payment-payload, x-payment-signature, x-payment-version, x-payment-scheme, x-payment-network, X-Receipt" always;
    }

    # ── Hermes outbound lifecycle events (signed HMAC-SHA256 verifier) ──
    location = /hermes-events {
        proxy_pass http://127.0.0.1:8787;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # ── Hermes ops telemetry consumer (aggregate + failure feed) ──
    location /hermes-ops/ {
        proxy_pass http://127.0.0.1:8788;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # -- HERMES 3D: Hermes Agent on an Alexa/Echo Show screen --
    location ^~ /alexa {
        proxy_pass http://127.0.0.1:8790;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
    location ^~ /hermes-3d/ {
        proxy_pass http://127.0.0.1:8790/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;          # SSE: the device page wants events as they happen
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
    # NEVER SLEEPS remaining three (temporary)
    location ^~ /dl-171dd4aaa10cd4ae/ {
        add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
        alias /var/www/html/masters-171dd4aaa10cd4ae/;
        autoindex on;
        autoindex_exact_size off;
        add_header X-Robots-Tag "noindex, nofollow";
    }

}

# HTTP redirect
server {
    server_tokens off;
    if ($host = "api.d0xeddev.com") {
        return 301 https://$host$request_uri;
    }
    listen 80;
    server_name api.d0xeddev.com;
    return 404;

        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 30s;
}

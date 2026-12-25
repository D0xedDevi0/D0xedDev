/**
 * D0xedDev x402 Payment Server
 * Monetizes the Agent Social Hub via x402 protocol on Base (Mainnet or Testnet)
 *
 * Set X402_NETWORK=testnet (default) for Base Sepolia with public facilitator.
 * Set X402_NETWORK=mainnet for Base Mainnet with CDP JWT auth.
 */

import express from 'express';
import * as Sentry from '@sentry/node';
import { generateJwt } from '@coinbase/cdp-sdk/auth';
import { verifyMessage } from 'ethers';
import { networkConfig, NETWORK, FACILITATOR_URL, payTo, cdpKey, ADMIN_WALLET } from './config.js';
import { corsMiddleware } from './middleware/cors.js';
import { x402PaymentMiddleware } from './middleware/x402-payment.js';
import { createEscrowMiddleware } from './lib/escrow-middleware.js';
import { securityHeaders } from './middleware/security-headers.js';
import { errorHandler } from './middleware/error-handler.js';
import { cleanupRateLimiter, checkRateLimit } from './middleware/rate-limit.js';
import { validateEnv } from './lib/env-validator.js';
import agentRoutes from './routes/agents.js';
import messageRoutes from './routes/messages.js';
import taskRoutes, { getTaskCount } from './routes/tasks.js';
import tradingRoutes from './routes/trading.js';
import revenueRoutes from './routes/revenue.js';
import intelRoutes from './routes/intel.js';
import scamRoutes from './routes/scam.js';
import paymentRoutes from './routes/payments.js';
import adminRoutes from './routes/admin.js';
import healthRoutes from './routes/health.js';
import openclawRoutes from './routes/openclaw.js';
import socialRoutes from './routes/social.js';
import mlRoutes from './routes/ml.js';
import marketplaceRoutes from './routes/marketplace.js';
import governanceRoutes from './routes/governance.js';
import showcaseRoutes from './routes/showcase.js';
import learnRoutes from './routes/learn.js';
import ethSkillsRoutes from './routes/eth-skills.js';
import sponsorshipRoutes from './routes/sponsorships.js';
import nukemListRoutes from './routes/nukem-list.js';
import nukemAppealRoutes from './routes/nukem-appeals.js';
import flywheelRoutes from './routes/flywheel.js';
import { triggerBurn } from './lib/flywheel-client.js';
import { ENDPOINT_PRICING } from './lib/utils.js';

// 🛡️ Validate critical environment variables before doing anything else.
// Fails fast with a descriptive error if any required var is missing or invalid.
validateEnv();

// Precompile endpoint patterns once at startup for the flywheel hook middleware.
const PRICED_ENDPOINT_PATTERNS = Object.entries(ENDPOINT_PRICING).map(([path, config]) => ({
  regex: new RegExp(`^${path.replace(/\/:([^/]+)/g, '/[^/]+')}$`),
  method: config.method,
  config,
}));

// x402-6: Express endpoints that map to on-chain registered receipt services.
// Only these POST a receipt; amountUsdc is derived from ENDPOINT_PRICING (USD → 6-dec raw).
const RECORDED_SERVICES = {
  'POST /api/scam-score': { service: 'scam-score' },
  'GET /api/agent-intel': { service: 'agent-intel' },
  'GET /api/trading/signals': { service: 'trading-signals' },
  'GET /api/social/generate': { service: 'social-generate' },
  'GET /api/agents/directory/premium': { service: 'agent-directory-premium' },
};

const app = express();
const PORT = process.env.X402_SERVER_PORT || 4020;

// --- Sentry Error Tracking ---
Sentry.init({
  dsn: process.env.SENTRY_DSN_BACKEND,
  environment: process.env.NODE_ENV || 'production',
  tracesSampleRate: 0.1,
  release: process.env.GIT_COMMIT_SHA || 'unknown',
  integrations: [
    Sentry.expressIntegration(),
  ],
});

console.log(`✨ D0xedDev x402 Server`);
console.log(`💰 Payment recipient: ${payTo}`);
console.log(`🔗 Network: ${networkConfig.name} (${NETWORK})`);
console.log(`🏦 Facilitator: ${FACILITATOR_URL}`);
if (networkConfig.requiresAuth) {
  console.log(`🔐 Auth: JWT with ECDSA ES256`);
} else {
  console.log(`🔓 Auth: None (public facilitator)`);
}

// --- Core middleware ---
app.use(corsMiddleware);

// --- Security Headers (CSP, HSTS, X-Frame-Options, etc.) ---
app.use(securityHeaders);

// 🛡️ Body size limits — explicit defense-in-depth against large-payload DoS attacks.
// 100kb covers all legitimate API payloads (agent registration, task submission, etc.).
// URL-encoded bodies are only used by form submissions and are capped at 50kb.
// Both limits are tunable via environment variables for deployment-specific needs.
const JSON_BODY_LIMIT = process.env.JSON_BODY_LIMIT || '100kb';
const URL_BODY_LIMIT = process.env.URL_BODY_LIMIT || '50kb';
app.use(express.json({ limit: JSON_BODY_LIMIT }));
app.use(express.urlencoded({ extended: false, limit: URL_BODY_LIMIT }));

// Set Sentry user context from wallet address when available
app.use((req, res, next) => {
  const wallet = req.body?.wallet || req.query?.wallet;
  if (wallet) {
    Sentry.setUser({ id: wallet });
  } else {
    Sentry.setUser({ id: 'anonymous' });
  }
  // Clear user context when the response finishes to prevent leaking
  // wallet identity between requests in shared server memory.
  res.on('finish', () => {
    Sentry.setUser(null);
  });
  next();
});

// --- Free routes registered before x402 payment gate ---
// (x402 uses exact path matching, but we register these first to make the intent explicit)
app.use('/api', revenueRoutes);
app.use('/api', paymentRoutes);
// Free messaging endpoints: count + inbox for wallet-authenticated owners
app.use('/api', messageRoutes);
// Free governance + staking stats — no payment required
app.use('/api', governanceRoutes);
// Free on-chain flywheel stats — Coming Soon stub until DEVIO_FLYWHEEL_ADDRESS is set
app.use('/api', flywheelRoutes);
// Community showcase — free endpoint, registered before x402 gate
app.use('/api', showcaseRoutes);
// Eth-skills free endpoints (GET /api/eth-skills and GET /api/eth-skills/:topic)
// registered before x402 gate; GET /api/contract-registry is gated after.
app.use('/api', ethSkillsRoutes);
// Sponsorship intake lane — free public endpoint with built-in filtering/rate-limiting.
app.use('/api', sponsorshipRoutes);
// OpenClaw free endpoints (agent-card + collaborate) — registered before x402 gate
// Note: GET /api/collaborations is NOT included here; it is registered after the gate.

// The exact free aggregate must run before the paid task-detail matcher.
app.get('/api/tasks/count', getTaskCount);

// --- x402 Payment Middleware ---
// Only gates the explicitly listed paths; all unlisted paths pass through.
app.use(createEscrowMiddleware(x402PaymentMiddleware));

// --- Deflationary Flywheel Hook ---
// For x402-protocol payments, fire-and-forget burn after successful payment verification.
// x402/express sets the X-Payment-Response header when a payment is accepted.
app.use((req, res, next) => {
  const endpoint = req.path;
  const match = PRICED_ENDPOINT_PATTERNS.find(({ regex, method }) =>
    regex.test(endpoint) && req.method === method
  );

  if (match) {
    res.on('finish', () => {
      // Only trigger on successful responses for payment-gated endpoints
      if (res.statusCode >= 200 && res.statusCode < 300) {
        // x402-6: derive the payer from the settled v2 PAYMENT-RESPONSE header
        // (base64 JSON), falling back to legacy x-payment-sender / ?wallet=.
        let payerAddress = req.headers['x-payment-sender'] || req.query?.wallet || null;
        if (!payerAddress) {
          const prh = res.getHeader('payment-response');
          if (prh) {
            const s = String(prh);
            try { payerAddress = JSON.parse(Buffer.from(s, 'base64').toString('utf8')).payer || null; }
            catch { try { payerAddress = JSON.parse(s).payer || null; } catch {} }
          }
        }
        if (!payerAddress) return;
        // x402-6: record the settled payment on-chain via the VPS recorder.
        // Express is long-lived, so this fire-and-forget lands (unlike Bankr handlers);
        // it runs after res.finish, adding no client latency. Registered services only.
        const rec = RECORDED_SERVICES[`${req.method} ${endpoint}`];
        if (rec) {
          fetch('https://api.d0xeddev.com/x402/record-receipt', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Recorder-Token': process.env.X402_RECORDER_TOKEN || process.env.X_RECORDER_TOKEN || '' },
            body: JSON.stringify({ service: rec.service, amountUsdc: Math.round(match.config.usdc * 1e6) }),
            signal: AbortSignal.timeout(20000),
          }).then(async (r) => {
            if (r.ok) console.log(`[recorder] ✅ express receipt: ${rec.service}`);
            else console.warn(`[recorder] ⚠️ HTTP ${r.status}: ${(await r.text().catch(() => '')).slice(0, 160)}`);
          }).catch((e) => console.warn(`[recorder] ❌ ${rec.service}: ${e.message}`));
        }
        triggerBurn(payerAddress, match.config.usdc).then((result) => {
          if (result.dryRun) {
            console.log(`[flywheel] DRY RUN x402 burn: ${payerAddress} ${match.config.usdc} USDC (${endpoint})`);
          } else if (result.success) {
            console.log(`[flywheel] ✅ x402 burn tx: ${result.txHash} (${endpoint})`);
          } else {
            console.warn(`[flywheel] ⚠️ x402 burn skipped: ${result.error}`);
          }
        }).catch((err) => {
          console.warn(`[flywheel] ❌ burn error: ${err.message}`);
          Sentry.captureException(err);
        }); // never propagate errors
      }
    });
  }

  next();
});

// --- All remaining routes ---
// Free sub-routes within each router (e.g. /api/trading/stats, /api/tasks/count) are
// not in the payment config, so they pass through the gate above automatically.
app.use('/api', tradingRoutes);
app.use('/api', taskRoutes);
app.use('/api', intelRoutes);
app.use('/api', scamRoutes);
app.use('/api', mlRoutes);
app.use('/api', nukemListRoutes);
app.use('/api', nukemAppealRoutes);
app.use('/api', adminRoutes);
// OpenClaw routes — all three endpoints registered here.
// GET /api/agent-card and POST /api/collaborate are free (not in x402 config);
// GET /api/collaborations is x402-gated (configured in middleware/x402-payment.js).
app.use('/api', openclawRoutes);
app.use('/api', socialRoutes);
app.use('/api', marketplaceRoutes);
app.use('/api', agentRoutes);
// Learn hub routes — registered after x402 gate so GET /api/learn/stats is properly gated.
// Free routes (/learn/quests, /learn/tools) are not in the x402 config and pass through automatically.
app.use('/api', learnRoutes);

// --- Health / info routes (GET / and GET /health) ---
app.use(healthRoutes);

// --- Utility / debug routes ---

// Sensitive JWT claims that must never be exposed, even in dev mode.
// sub = wallet address (replay/forgery risk), jti = token ID (uniqueness anchor)
const REDACTED_JWT_CLAIMS = new Set(['sub', 'jti']);

// GET /debug/jwt — diagnostic endpoint: inspect current JWT auth configuration.
// 🚫 PRODUCTION: requires admin wallet header authentication to access.
// 🔍 DEV/TEST: returns sanitised diagnostics with sensitive claims redacted.
app.get('/debug/jwt', async (req, res) => {
  // 🛡️ Strict rate limit — 10 req/min per IP to prevent brute-force against admin auth
  if (!checkRateLimit(req.ip, 10, 60000, res)) {
    return res.status(429).json({ error: 'Too many requests' });
  }

  // Gate: in production, require admin wallet signature via request headers.
  if (process.env.NODE_ENV === 'production') {
    const wallet = req.headers['x-wallet-address'];
    const signature = req.headers['x-wallet-signature'];
    const timestamp = req.headers['x-signature-timestamp'];

    if (!wallet || !signature || !timestamp) {
      return res.status(403).json({ error: 'Admin authentication required in production' });
    }

    // Verify timestamp is within 5 minutes (prevent replay attacks)
    const ts = parseInt(timestamp, 10);
    if (isNaN(ts) || Math.abs(Date.now() - ts) > 300_000) {
      return res.status(403).json({ error: 'Signature expired' });
    }

    // Verify wallet is the admin wallet
    if (wallet.toLowerCase() !== ADMIN_WALLET.toLowerCase()) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    // Verify the ECDSA signature — use a fixed message to prevent path-based replay attacks
    const message = `devio:admin:/debug/jwt:${Math.floor(ts / 1000)}`;
    let recovered;
    try {
      recovered = verifyMessage(message, signature);
    } catch {
      return res.status(403).json({ error: 'Invalid signature' });
    }
    if (recovered.toLowerCase() !== ADMIN_WALLET.toLowerCase()) {
      return res.status(403).json({ error: 'Signature does not match admin wallet' });
    }
  }

  if (!networkConfig.requiresAuth) {
    return res.json({
      status: 'info',
      message: 'JWT auth is not active (testnet mode uses public facilitator).',
      network: networkConfig.name,
    });
  }

  const diag = {
    network: networkConfig.name,
    facilitator: FACILITATOR_URL,
    keyLoaded: cdpKey !== null,
    keyName: cdpKey ? cdpKey.name : null,
    keyPemHeader: cdpKey
      ? (
        cdpKey.privateKey.includes('-----BEGIN EC PRIVATE KEY-----')
          ? '-----BEGIN EC PRIVATE KEY-----'
          : cdpKey.privateKey.includes('-----BEGIN PRIVATE KEY-----')
            ? '-----BEGIN PRIVATE KEY-----'
            : 'UNKNOWN (not a recognized PEM header)'
      )
      : null,
    keyHasRealNewlines: cdpKey ? cdpKey.privateKey.includes('\n') : null,
    jwtTest: null,
    jwtError: null,
  };

  if (cdpKey) {
    try {
      const urlObj = new URL(FACILITATOR_URL);
      const jwt = await generateJwt({
        apiKeyId: cdpKey.name,
        apiKeySecret: cdpKey.privateKey,
        requestMethod: 'POST',
        requestHost: urlObj.hostname,
        requestPath: urlObj.pathname,
        expiresIn: 60,
      });
      // Return header + redacted payload preview only (never expose full token).
      // Sensitive claims (sub, jti) are stripped to prevent replay/forgery attacks.
      const parts = jwt.split('.');
      const rawPayload = parts[1]
        ? JSON.parse(Buffer.from(parts[1], 'base64url').toString())
        : null;
      const redactedPayload = rawPayload
        ? Object.fromEntries(
            Object.entries(rawPayload).map(([k, v]) =>
              REDACTED_JWT_CLAIMS.has(k) ? [k, '[redacted]'] : [k, v]
            )
          )
        : null;
      diag.jwtTest = {
        generated: true,
        header: parts[0] ? JSON.parse(Buffer.from(parts[0], 'base64url').toString()) : null,
        payloadPreview: redactedPayload,
      };
    } catch (err) {
      diag.jwtTest = { generated: false };
      diag.jwtError = err.message;
    }
  }

  res.json({ status: 'ok', diagnostics: diag });
});

// Sentry error handler must be registered after all routes
Sentry.setupExpressErrorHandler(app);
app.use(errorHandler);

// --- Start ---
const authLine = networkConfig.requiresAuth
  ? '🔐 Auth: CDP JWT (ECDSA ES256)'
  : '🔓 Auth: None (public facilitator)';

// Security status summary — built once at startup for the banner.
const isProduction = process.env.NODE_ENV === 'production';
const debugEndpointStatus = isProduction
  ? '🔐 Debug endpoints: ADMIN AUTH REQUIRED (production mode)'
  : '🔍 Debug endpoints: ENABLED (non-production — never expose in prod!)';
const _rateLimitWindowRaw = Number(process.env.RATE_LIMIT_WINDOW_MS);
const rateLimitWindow = process.env.RATE_LIMIT_WINDOW_MS && !isNaN(_rateLimitWindowRaw)
  ? `${_rateLimitWindowRaw / 1000}s window`
  : '60s window (default)';
const rateLimitMax = process.env.RATE_LIMIT_MAX_REQUESTS || '20 req (default)';
const rateLimiterStatus = `✅ Rate limiter: ON — ${rateLimitMax} / ${rateLimitWindow}`;
const corsOrigins = process.env.CORS_ALLOWED_ORIGINS
  ? process.env.CORS_ALLOWED_ORIGINS.split(',').map((o) => o.trim()).join(', ')
  : 'localhost:3000, d0xeddev.com (defaults)';
const corsStatus = `🌐 CORS origins: ${corsOrigins}`;

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`
══════════════════════════════════════════════
🚀 D0xedDev x402 Server LIVE on port ${PORT}
══════════════════════════════════════════════
${authLine}
🌐 Network: ${networkConfig.name}
──────────────── Security Status ────────────
${debugEndpointStatus}
${rateLimiterStatus}
✅ Env validation: PASSED
${corsStatus}
──────────────────────────────────────────────
💰 GET /api/hub-data             → 0.01 USDC
💰 GET /api/agent-intel          → 0.05 USDC
💰 GET /api/trading/positions    → 0.02 USDC
💰 GET /api/trading/signals      → 0.01 USDC
💰 GET /api/agents/:id           → 0.01 USDC
💰 GET /api/tasks                → 0.02 USDC
💰 GET /api/tasks/:id            → 0.01 USDC
💰 POST /api/scam-score          → 0.01 USDC
💰 GET /api/ml/model-stats       → 0.02 USDC
🆓 GET /api/trading/stats        → Trading stats
🆓 GET /api/agents               → Public agent list (name, capabilities, status only)
🆓 GET /api/agents/:id/profile  → Free public agent profile
🆓 GET /api/agents/:id/earnings  → Agent earnings summary (public)
🆓 POST /api/agents              → Register agent (wallet signature required)
🆓 PATCH /api/agents/:id         → Update agent (wallet signature required)
🆓 DELETE /api/agents/:id        → Delete agent (wallet signature required)
🆓 POST /api/tasks               → Submit task (auto-routes)
🆓 GET /api/tasks/count          → Task counts by status
🆓 GET /api/revenue              → Revenue dashboard
🆓 PATCH /api/tasks/:id/handoff  → Agent handoff (signed)
🔐 GET /api/admin/dashboard      → Admin dashboard (wallet-signed)
🔐 GET /api/admin/tasks          → Admin task list (wallet-signed)
🔐 GET /api/admin/agents/health  → Admin agent health (wallet-signed)
🔐 GET /api/admin/audit-log      → Admin audit log (wallet-signed)
🆓 GET /                        → Info
🆓 GET /health                  → Health check
🔐 GET /debug/jwt               → JWT diagnostics (admin auth required in production)
🆓 GET /api/agent-card          → OpenClaw agent card
🆓 POST /api/collaborate        → OpenClaw collaboration proposal
🆓 GET /api/hub/stats           → Hub statistics (free)
💰 GET /api/collaborations      → OpenClaw collaboration board (0.01 USDC)
💰 GET /api/social/analytics    → Social engine engagement analytics (0.02 USDC)
💰 GET /api/social/generate     → On-demand tweet generation (0.05 USDC)
💰 GET /api/agents/directory/premium → Full directory + private stats (0.03 USDC)
💰 POST /api/agents/invoke      → Agent marketplace invocation (0.01 USDC)
💰 GET /api/agents/analytics    → Hub analytics & network graph (0.05 USDC)
🆓 GET /api/agents/:id/messages/count → Message count for an agent (free)
🔐 POST /api/agents/:id/messages    → Send message to agent (wallet-signed)
🔐 GET /api/agents/:id/messages     → Read inbox (agent wallet owner only)
🔐 PATCH /api/messages/:id/read     → Mark message as read (agent wallet owner only)
══════════════════════════════════════════════
  `);
});

// --- Graceful Shutdown ---
function gracefulShutdown(signal) {
  console.log(`\n⚠️  Received ${signal} — shutting down gracefully...`);

  server.close((err) => {
    if (err) {
      console.error('❌ Error closing HTTP server:', err.message);
      process.exit(1);
    }

    // Clean up rate limiter state and stop background timers
    cleanupRateLimiter();

    console.log('✅ Server shut down cleanly. Goodbye! 👋');
    process.exit(0);
  });

  // Force-exit if shutdown takes longer than 10 seconds
  setTimeout(() => {
    console.error('❌ Graceful shutdown timed out — forcing exit.');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT',  () => gracefulShutdown('SIGINT'));

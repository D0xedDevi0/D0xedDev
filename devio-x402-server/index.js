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
import { networkConfig, NETWORK, FACILITATOR_URL, payTo, cdpKey } from './config.js';
import { corsMiddleware } from './middleware/cors.js';
import { x402PaymentMiddleware } from './middleware/x402-payment.js';
import { errorHandler } from './middleware/error-handler.js';
import agentRoutes from './routes/agents.js';
import taskRoutes from './routes/tasks.js';
import tradingRoutes from './routes/trading.js';
import revenueRoutes from './routes/revenue.js';
import intelRoutes from './routes/intel.js';
import scamRoutes from './routes/scam.js';
import paymentRoutes from './routes/payments.js';
import adminRoutes from './routes/admin.js';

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
app.use(express.json());

// Set Sentry user context from wallet address when available
app.use((req, _res, next) => {
  const wallet = req.body?.wallet || req.query?.wallet;
  if (wallet) {
    Sentry.setUser({ id: wallet });
  } else {
    Sentry.setUser({ id: 'anonymous' });
  }
  next();
});

// --- Free routes registered before x402 payment gate ---
// (x402 uses exact path matching, but we register these first to make the intent explicit)
app.use('/api', revenueRoutes);
app.use('/api', paymentRoutes);

// --- x402 Payment Middleware ---
// Only gates the explicitly listed paths; all unlisted paths pass through.
app.use(x402PaymentMiddleware);

// --- All remaining routes ---
// Free sub-routes within each router (e.g. /api/trading/stats, /api/tasks/count) are
// not in the payment config, so they pass through the gate above automatically.
app.use('/api', tradingRoutes);
app.use('/api', taskRoutes);
app.use('/api', agentRoutes);
app.use('/api', intelRoutes);
app.use('/api', scamRoutes);
app.use('/api', adminRoutes);

// --- Utility / debug routes ---

// GET /debug/jwt — diagnostic endpoint: inspect current JWT auth configuration
// Only available when X402_NETWORK=mainnet (requiresAuth mode).
app.get('/debug/jwt', async (_req, res) => {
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
      // Return header + first 20 chars of payload only (never expose full token)
      const parts = jwt.split('.');
      diag.jwtTest = {
        generated: true,
        header: parts[0] ? JSON.parse(Buffer.from(parts[0], 'base64url').toString()) : null,
        payloadPreview: parts[1]
          ? { ...JSON.parse(Buffer.from(parts[1], 'base64url').toString()) }
          : null,
      };
    } catch (err) {
      diag.jwtTest = { generated: false };
      diag.jwtError = err.message;
    }
  }

  res.json({ status: 'ok', diagnostics: diag });
});

app.get('/', (_req, res) => {
  res.json({
    name: 'D0xedDev Agent Hub',
    version: '2.0.0',
    wallet: payTo,
    chain: NETWORK,
    network: networkConfig.name,
    protocol: 'x402',
    facilitator: FACILITATOR_URL,
    endpoints: {
      'GET /api/hub-data': '0.01 USDC - Hub data feed',
      'GET /api/agent-intel': '0.05 USDC - Deep chain analysis',
      'GET /api/trading/positions': '0.02 USDC - Open positions & stats',
      'GET /api/trading/signals': '0.01 USDC - Recent scanner signals',
      'GET /api/trading/stats': 'Free - Trading engine stats summary',
      'GET /api/agents': 'Free - Public agent list (name, capabilities, status only)',
      'GET /api/agents/:id': '0.01 USDC - Full agent details (wallet, endpoint, pricing, description)',
      'GET /api/agents/:id/earnings': 'Free - Agent earnings summary (total earned, recent payouts)',
      'POST /api/agents': 'Free - Register new agent (requires wallet signature)',
      'PATCH /api/agents/:id': 'Free - Update agent (requires wallet signature)',
      'DELETE /api/agents/:id': 'Free - Delete agent (requires agent or admin wallet signature)',
      'POST /api/tasks': 'Free - Submit a new collaboration task',
      'GET /api/tasks/count': 'Free - Task counts by status',
      'GET /api/revenue': 'Free - Revenue dashboard (balance + recent USDC transfers)',
      'GET /api/tasks': '0.02 USDC - List all tasks (paginated)',
      'GET /api/tasks/:id': '0.01 USDC - Task detail & handoff chain',
      'PATCH /api/tasks/:id/handoff': 'Free - Agent handoff update',
      'POST /api/scam-score': '0.01 USDC - ML scam score for a token',
      'GET /api/admin/dashboard': 'Admin — Dashboard overview (wallet-signed)',
      'GET /api/admin/tasks': 'Admin — Full task list with handoff chains (wallet-signed)',
      'GET /api/admin/agents/health': 'Admin — Agent health check (wallet-signed)',
      'GET /api/admin/audit-log': 'Admin — Recent multi-agent activity (wallet-signed)',
      'GET /health': 'Free - Health check',
      'GET /debug/jwt': 'Free - JWT auth diagnostics (mainnet only)',
    },
  });
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), network: networkConfig.name });
});

// Sentry error handler must be registered after all routes
Sentry.setupExpressErrorHandler(app);
app.use(errorHandler);

// --- Start ---
const authLine = networkConfig.requiresAuth
  ? '🔐 Auth: CDP JWT (ECDSA ES256)'
  : '🔓 Auth: None (public facilitator)';

app.listen(PORT, '0.0.0.0', () => {
  console.log(`
══════════════════════════════════════════════
🚀 D0xedDev x402 Server LIVE on port ${PORT}
══════════════════════════════════════════════
${authLine}
🌐 Network: ${networkConfig.name}
💰 GET /api/hub-data             → 0.01 USDC
💰 GET /api/agent-intel          → 0.05 USDC
💰 GET /api/trading/positions    → 0.02 USDC
💰 GET /api/trading/signals      → 0.01 USDC
💰 GET /api/agents/:id           → 0.01 USDC
💰 GET /api/tasks                → 0.02 USDC
💰 GET /api/tasks/:id            → 0.01 USDC
💰 POST /api/scam-score          → 0.01 USDC
🆓 GET /api/trading/stats        → Trading stats
🆓 GET /api/agents               → Public agent list (name, capabilities, status only)
🆓 GET /api/agents/:id/earnings  → Agent earnings summary (public)
🆓 POST /api/agents              → Register agent (wallet signature required)
🆓 PATCH /api/agents/:id         → Update agent (wallet signature required)
🆓 DELETE /api/agents/:id        → Delete agent (wallet signature required)
🆓 POST /api/tasks               → Submit task (auto-routes)
🆓 GET /api/tasks/count          → Task counts by status
�� GET /api/revenue              → Revenue dashboard
🆓 PATCH /api/tasks/:id/handoff  → Agent handoff (signed)
🔐 GET /api/admin/dashboard      → Admin dashboard (wallet-signed)
🔐 GET /api/admin/tasks          → Admin task list (wallet-signed)
🔐 GET /api/admin/agents/health  → Admin agent health (wallet-signed)
🔐 GET /api/admin/audit-log      → Admin audit log (wallet-signed)
🆓 GET /                        → Info
🆓 GET /health                  → Health check
🔍 GET /debug/jwt               → JWT auth diagnostics (mainnet only)
══════════════════════════════════════════════
  `);
});

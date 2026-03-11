import { Router } from 'express';
import { FACILITATOR_URL, NETWORK, networkConfig, payTo } from '../config.js';

const router = Router();

router.get('/', (_req, res) => {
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
      'GET /api/learn/quests': 'Free - Quest metadata list',
      'GET /api/learn/quests/:slug': 'Free - Quest detail by slug',
      'GET /api/learn/tools': 'Free - Developer tools directory categories',
      'GET /api/learn/stats': '0.01 USDC - Platform learning stats',
      'GET /health': 'Free - Health check',
      'GET /debug/jwt': 'Free - JWT auth diagnostics (mainnet only)',
    },
  });
});

router.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), network: networkConfig.name });
});

export default router;

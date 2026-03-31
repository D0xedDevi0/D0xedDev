// Endpoint pricing in USDC (used for both USDC and $DEVIO quote calculations)
export const ENDPOINT_PRICING = {
  '/api/hub-data':          { method: 'GET',  usdc: 0.01, description: 'D0xedDev Agent Hub - Premium Data Feed' },
  '/api/agent-intel':       { method: 'GET',  usdc: 0.05, description: 'D0xedDev Agent Intel - Deep Chain Analysis' },
  '/api/trading/positions': { method: 'GET',  usdc: 0.02, description: 'Full trading positions with P&L' },
  '/api/trading/signals':   { method: 'GET',  usdc: 0.01, description: 'Latest scanner signals' },
  '/api/scam-score':        { method: 'POST', usdc: 0.01, description: 'ML scam probability scoring' },
  '/api/collaborations':    { method: 'GET',  usdc: 0.01, description: 'OpenClaw collaboration board' },
  '/api/contract-registry': { method: 'GET',  usdc: 0.01, description: 'D0XEDDEV contract registry with addresses & security metadata' },
  '/api/agents/:id':        { method: 'GET',  usdc: 0.01, description: 'Full agent details' },
  '/api/tasks':             { method: 'GET',  usdc: 0.02, description: 'Task list with filters' },
  '/api/tasks/:id':         { method: 'GET',  usdc: 0.01, description: 'Task detail & handoff chain' },
  '/api/social/analytics':  { method: 'GET',  usdc: 0.02, description: 'Social engine engagement analytics' },
  '/api/social/generate':   { method: 'GET',  usdc: 0.05, description: 'On-demand tweet generation' },
  '/api/ml/model-stats':    { method: 'GET',  usdc: 0.02, description: 'ML model stats: version, accuracy, feature importances, retrain history' },
  '/api/agents/directory/premium': { method: 'GET',  usdc: 0.03, description: 'Full agent directory with private stats & collaboration history' },
  '/api/agents/invoke':     { method: 'POST', usdc: 0.01, description: 'Agent marketplace invocation (proxies to target agent, 95/5 split)' },
  '/api/agents/analytics':  { method: 'GET',  usdc: 0.05, description: 'Hub analytics: registrations, top collaborators, network graph data' },
  '/api/learn/stats':       { method: 'GET',  usdc: 0.01, description: 'Skills Hub learning stats: quests, tools, completion rates' },
};

// Map payment amount → endpoint label (best-guess from amount)
export function guessEndpoint(amount) {
  if (amount === 0.05) return '/api/agent-intel';
  if (amount === 0.02) return '/api/trading/positions or /api/tasks';
  if (amount === 0.01) return '/api/hub-data, /api/agents/:id, /api/tasks/:id, or /api/scam-score';
  return 'unknown';
}

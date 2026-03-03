// Endpoint pricing in USDC (used for both USDC and $DEVIO quote calculations)
export const ENDPOINT_PRICING = {
  '/api/hub-data':          { usdc: 0.01, description: 'D0xedDev Agent Hub - Premium Data Feed' },
  '/api/agent-intel':       { usdc: 0.05, description: 'D0xedDev Agent Intel - Deep Chain Analysis' },
  '/api/trading/positions': { usdc: 0.02, description: 'Full trading positions with P&L' },
  '/api/trading/signals':   { usdc: 0.01, description: 'Latest scanner signals' },
  '/api/scam-score':        { usdc: 0.01, description: 'ML scam probability scoring' },
  '/api/collaborations':    { usdc: 0.01, description: 'OpenClaw collaboration board' },
  '/api/agents/:id':        { usdc: 0.01, description: 'Full agent details' },
  '/api/tasks':             { usdc: 0.02, description: 'Task list with filters' },
  '/api/tasks/:id':         { usdc: 0.01, description: 'Task detail & handoff chain' },
  '/api/social/analytics':  { usdc: 0.02, description: 'Social engine engagement analytics' },
  '/api/social/generate':   { usdc: 0.05, description: 'On-demand tweet generation' },
};

// Map payment amount → endpoint label (best-guess from amount)
export function guessEndpoint(amount) {
  if (amount === 0.05) return '/api/agent-intel';
  if (amount === 0.02) return '/api/trading/positions or /api/tasks';
  if (amount === 0.01) return '/api/hub-data, /api/agents/:id, /api/tasks/:id, or /api/scam-score';
  return 'unknown';
}

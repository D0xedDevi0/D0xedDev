import { NextResponse } from 'next/server';

// topAgents will be populated by the agent registry in Phase 4.
// scamAlerts will be populated by the ML prediction layer in Phase 3.
// x402 payment gating happens at the Express server level (api.d0xeddev.com).

export async function GET() {
  return NextResponse.json({
    timestamp: new Date().toISOString(),
    topAgents: [] as unknown[],
    marketSignals: {
      sentiment: 'neutral',
      volume24h: '0',
      trend: 'unknown',
    },
    scamAlerts: [] as unknown[],
  });
}

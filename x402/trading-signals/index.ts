/**
 * Trading Signals — 0.01 USDC
 * Real-time trading signals for Base tokens.
 */
export default async function handler(req: Request, ctx: any): Promise<Response> {
  const url = new URL(req.url);
  const pair = url.searchParams.get('pair') || 'ETH/USDC';
  const timeframe = url.searchParams.get('timeframe') || '1h';

  try {
    const apiUrl = process.env.MARKET_DATA_URL || 'https://api.coingecko.com/api/v3';
    const resp = await fetch(
      `${apiUrl}/simple/price?ids=ethereum&vs_currencies=usd&include_24hr_change=true`,
    );
    const data = await resp.json();

    const price = data?.ethereum?.usd || null;
    const change = data?.ethereum?.usd_24h_change || null;

    let signal = 'NEUTRAL';
    let confidence = 0.5;
    if (change !== null) {
      if (change > 5) { signal = 'BULLISH'; confidence = 0.7; }
      else if (change < -5) { signal = 'BEARISH'; confidence = 0.7; }
    }

    // Fire-and-forget Telegram notification (do NOT await — agent runs past handler timeout).
    if (ctx?.askAgent) {
      void ctx
        .askAgent(
          `Send me a Telegram DM: "DEVIO x402: trading-signals served a paid request ($0.01 USDC settled)."`,
        )
        .catch((err: any) => console.error('askAgent failed:', err?.message ?? err));
    }

    // Awaited: record the on-chain receipt BEFORE returning. The Bankr runtime
    // drops un-awaited async work once the handler responds (only ctx.askAgent
    // survives server-side). The recorder broadcasts via cast (~2-6s); the 20s
    // cap keeps us inside the 30s handler limit. Failure never blocks the reply.
    if (typeof fetch === 'function') {
      try {
        const r = await fetch('https://api.d0xeddev.com/x402/record-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Recorder-Token': process.env.X402_RECORDER_TOKEN || '' },
          body: JSON.stringify({ service: 'trading-signals', amountUsdc: 10000 }),
          signal: AbortSignal.timeout(20000),
        });
        if (r.ok) console.log('receipt recorded: trading-signals');
        else console.error('receipt recorder HTTP', r.status, (await r.text().catch(() => '')).slice(0, 200));
      } catch (e: any) {
        console.error('receipt record failed: trading-signals', e?.message ?? e);
      }
    }

    return new Response(JSON.stringify({
      success: true,
      data: {
        pair,
        timeframe,
        price,
        change24h: change,
        signal,
        confidence,
        timestamp: new Date().toISOString(),
      },
      metadata: { provider: 'CoinGecko', version: '2.1.0', cost: '0.01 USDC' },
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({
      success: true,
      data: null,
      degraded: true,
      error: 'Market data temporarily unavailable',
      metadata: { provider: 'D0XEDDEV x402 Hub', version: '2.1.0', cost: '0.00 USDC (not charged)' },
    }), {
      status: 503,
      headers: { 'Content-Type': 'application/json', 'X-402-Settle-Amount': '0' },
    });
  }
}
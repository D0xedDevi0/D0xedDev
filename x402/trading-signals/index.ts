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

    // Fire-and-forget: record on-chain receipt
    if (typeof fetch === 'function' && process.env.X_RECORDER_TOKEN) {
      void fetch('https://api.d0xeddev.com/x402/record-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Recorder-Token': process.env.X_RECORDER_TOKEN ?? '' },
        body: JSON.stringify({ service: 'trading-signals', amountUsdc: 10000 }),
      }).catch(() => {});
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
/**
 * Social Generate — 0.05 USDC
 * Market-data-driven social content briefs for crypto audiences.
 * Self-contained: pulls REAL prices/24h changes from CoinGecko, then
 * renders honest, template-based copy labeled as such. No LLM, no fabrication.
 */
export default async function handler(req: Request, ctx: any): Promise<Response> {
  const url = new URL(req.url);
  const coin = (url.searchParams.get('coin') || 'bitcoin').trim().toLowerCase();
  const style = (url.searchParams.get('style') || 'hype').trim().toLowerCase();

  try {
    const resp = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(coin)}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true`,
    );
    if (!resp.ok) throw new Error('coingecko ' + resp.status);
    const data = await resp.json();
    const row = data?.[coin];
    if (!row?.usd) throw new Error('coin not found');

    const price = row.usd;
    const change = row.usd_24h_change ?? 0;
    const vol = row.usd_24h_vol ?? null;
    const dir = change >= 0 ? '🚀' : '📉';
    const verdict = change >= 5 ? 'momentum is real' : change <= -5 ? 'shakeout or setup' : 'rangebound';
    const volNote = vol ? ` 24h vol $${fmt(vol)}` : '';

    const briefs = {
      hype: `${coin.toUpperCase()} $${fmt(price)} ${dir} ${change >= 0 ? '+' : ''}${change.toFixed(2)}% (24h). ${verdict.charAt(0).toUpperCase() + verdict.slice(1)} — watching the tape.${volNote} NFA`,
      thesis: `${coin.toUpperCase()} at $${fmt(price)}, ${change >= 0 ? '+' : ''}${change.toFixed(2)}% on the day. Thesis: ${verdict} — entries over emotions.${volNote} DYOR`,
      fomo: `${coin.toUpperCase()} printing $${fmt(price)}${volNote}. ${change >= 0 ? '+' : ''}${change.toFixed(2)}% in 24h — ${verdict}. Not financial advice.`,
    };
    const text = briefs[style as keyof typeof briefs] || briefs.hype;

    // Fire-and-forget Telegram notification (do NOT await — agent runs past handler timeout).
    if (ctx?.askAgent) {
      void ctx
        .askAgent(
          `Send me a Telegram DM: "DEVIO x402: social-generate served a paid request ($0.05 USDC settled)."`,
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
          body: JSON.stringify({ service: 'social-generate', amountUsdc: 50000 }),
          signal: AbortSignal.timeout(20000),
        });
        if (r.ok) console.log('receipt recorded: social-generate');
        else console.error('receipt recorder HTTP', r.status, (await r.text().catch(() => '')).slice(0, 200));
      } catch (e: any) {
        console.error('receipt record failed: social-generate', e?.message ?? e);
      }
    }

    return new Response(JSON.stringify({
      success: true,
      data: {
        coin,
        style,
        price,
        change24h: change,
        vol24h: vol,
        content: text,
        generatedFrom: 'live-market-data',
        label: 'auto-generated brief from live CoinGecko data',
      },
      metadata: { provider: 'Devio Social Engine', version: '2.1.0', cost: '0.05 USDC' },
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({
      success: false,
      error: 'Market data unavailable — no content generated, not charged',
      degraded: true,
      metadata: { provider: 'Devio Social Engine', version: '2.1.0', cost: '0.00 USDC (not charged)' },
    }), {
      status: 503,
      headers: { 'Content-Type': 'application/json', 'X-402-Settle-Amount': '0' },
    });
  }
}

function fmt(n: number): string {
  if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(2) + 'K';
  if (n >= 1) return n.toFixed(2);
  return n.toPrecision(4);
}

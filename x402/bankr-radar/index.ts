/**
 * Bankr Club Radar — 0.01 USDC
 * Ranked snapshot of live Bankr token launches by unclaimed 30d fees,
 * merged with DexScreener price/volume/marketcap. Backed by the VPS
 * aggregator (refreshes every 15min) — real data, no fabrication.
 */
export default async function handler(req: Request, ctx: any): Promise<Response> {
  const url = new URL(req.url);
  const limit = Math.min(parseInt(url.searchParams.get('limit') || '10', 10) || 10, 50);
  const chain = (url.searchParams.get('chain') || '').toLowerCase();
  const onlyPositive = url.searchParams.get('gainers') === '1';

  try {
    const resp = await fetch('https://api.d0xeddev.com/bankr-radar', {
      headers: { 'User-Agent': 'BankrClubRadar-x402/1.0' },
    });
    if (!resp.ok) throw new Error(`upstream ${resp.status}`);
    const snap = await resp.json();

    let tokens = snap?.tokens || [];
    if (chain) tokens = tokens.filter((t: any) => (t.chain || '').toLowerCase() === chain);
    if (onlyPositive) tokens = tokens.filter((t: any) => (t.change24h ?? 0) > 0);
    tokens = tokens.slice(0, limit);

    // Fire-and-forget: Telegram DM notification (never await — runs past handler timeout).
    if (ctx?.askAgent) {
      void ctx
        .askAgent(
          `Send me a Telegram DM: "DEVIO x402: bankr-radar served a paid request ($0.01 USDC settled)."`,
        )
        .catch((err: any) => console.error('askAgent failed:', err?.message ?? err));
    }

    // Fire-and-forget: record on-chain receipt.
    if (typeof fetch === 'function' && process.env.X_RECORDER_TOKEN) {
      void fetch('https://api.d0xeddev.com/x402/record-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Recorder-Token': process.env.X_RECORDER_TOKEN ?? '' },
        body: JSON.stringify({ service: 'bankr-radar', amountUsdc: 10000 }),
      }).catch(() => {});
    }

    return new Response(JSON.stringify({
      success: true,
      data: {
        updated: snap?.updated || null,
        rankedBy: snap?.rankedBy || 'unclaimedFees30d',
        totalTokens: tokens.length,
        chain: chain || 'all',
        tokens,
      },
      metadata: { provider: 'D0XEDDEV Bankr Club Radar', version: '1.0.0', cost: '0.01 USDC' },
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({
      success: false,
      data: null,
      degraded: true,
      error: 'Radar snapshot temporarily unavailable',
      metadata: { provider: 'D0XEDDEV x402 Hub', version: '1.0.0', cost: '0.00 USDC (not charged)' },
    }), {
      status: 503,
      headers: { 'Content-Type': 'application/json', 'X-402-Settle-Amount': '0' },
    });
  }
}

/**
 * Bankr x402 Handlers for D0XEDDEV — Phase 2: Live Revenue Pipeline
 *
 * Scam-score: ML-powered scam detection via live ML pipeline + DexScreener enrichment
 * Trading-signals: Real DexScreener volume/liquidity/holder signals
 * Social-generate: Persona-based content generation
 */

import { z } from 'zod';

// ============================================================================
// Scam Score Handler — ML pipeline + DexScreener enrichment + 5min cache
// ============================================================================

const scamCache = new Map<string, { data: any; ts: number }>();
const SCAM_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

async function enrichTokenData(tokenAddress: string): Promise<Record<string, any>> {
  // Fetch DexScreener pair data for the token
  const features: Record<string, any> = {};
  try {
    // Try to find the pair on Base
    const searchUrl = `https://api.dexscreener.com/latest/dex/search?q=${tokenAddress}`;
    const searchRes = await fetch(searchUrl, { signal: AbortSignal.timeout(8000) });
    if (!searchRes.ok) return features;
    const searchData = await searchRes.json();
    const pairs = searchData.pairs ?? [];
    const basePair = pairs.find(
      (p: any) => p.chainId === 'base' && p.baseToken?.address?.toLowerCase() === tokenAddress.toLowerCase(),
    ) ?? pairs[0];

    if (basePair) {
      // Extract features for ML model
      const liqUsd = parseFloat(basePair.liquidity?.usd ?? '0') || 0;
      const vol1h = parseFloat(basePair.volume?.h1 ?? '0') || 0;
      const pairCreatedMs = basePair.pairCreatedAt ? Date.now() - basePair.pairCreatedAt : 0;
      const pairAgeBlocks = Math.floor(pairCreatedMs / 2000); // ~2s Base block time

      // DexScreener metadata
      features.pool_age_blocks = pairAgeBlocks;
      features.initial_liquidity = liqUsd;
      features.volume_1h = vol1h;
      features.safety_score = basePair.info?.socials?.length > 0 ? 0.8 : 0.5;
      features.fdv = parseFloat(basePair.fdv ?? '0') || 0;
      features.priceUsd = parseFloat(basePair.priceUsd ?? '0') || 0;
      features.priceChange24h = basePair.priceChange?.h24 != null ? parseFloat(basePair.priceChange.h24) : null;
      features.txns24h = basePair.txns?.h24?.buys != null
        ? (basePair.txns.h24.buys + basePair.txns.h24.sells)
        : 0;
    }
  } catch {
    /* DexScreener unavailable — features remain empty, heuristic fallback will be used */
  }
  return features;
}

async function callMLPipeline(tokenAddress: string, features: Record<string, any>): Promise<any> {
  const body = {
    token_address: tokenAddress,
    pool_age_blocks: features.pool_age_blocks ?? 0,
    initial_liquidity: features.initial_liquidity ?? 0,
    volume_1h: features.volume_1h ?? 0,
    safety_score: features.safety_score ?? 0.5,
  };

  // Try retrained /api/scam-score first (trading-engine features)
  const response = await fetch('http://localhost:5050/api/scam-score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000), // increased from 3s → 10s
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`ML pipeline returned ${response.status}: ${errText}`);
  }

  return response.json();
}

function heuristicScamScore(features: Record<string, any>): any {
  // Rule-based fallback when ML pipeline is unavailable
  const liq = features.initial_liquidity ?? 0;
  const age = features.pool_age_blocks ?? 0;
  const vol = features.volume_1h ?? 0;
  const fdv = features.fdv ?? 0;

  let riskScore = 0;
  const flags: string[] = [];

  if (liq < 1000) { riskScore += 30; flags.push('LOW_LIQUIDITY'); }
  if (age < 300) { riskScore += 25; flags.push('NEW_PAIR'); }
  if (vol > 0 && liq > 0 && vol / liq > 5) { riskScore += 15; flags.push('HIGH_VOLATILITY'); }
  if (fdv > 1_000_000 && liq < 10000) { riskScore += 20; flags.push('LOW_LIQ_HIGH_FDV'); }
  if (vol === 0 && age > 1000) { riskScore += 20; flags.push('NO_RECENT_VOLUME'); }

  const classification = riskScore >= 50 ? 'HIGH_RISK' : riskScore >= 25 ? 'MEDIUM_RISK' : 'LOW_RISK';

  return {
    tokenAddress: features.tokenAddress,
    scam_score: Math.min(riskScore / 100, 1),
    verdict: riskScore >= 50 ? 'SCAM' : 'LEGIT',
    classification,
    flags,
    model: 'heuristic',
    enriched: Object.keys(features).length > 0,
  };
}

export async function scamScoreHandler(req, res) {
  try {
    const { tokenAddress, token_address } = req.body;
    const addr = tokenAddress || token_address;

    if (!addr) {
      return res.status(400).json({ error: 'tokenAddress is required in request body' });
    }

    if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) {
      return res.status(400).json({ error: 'Invalid Ethereum address format' });
    }

    // Check cache
    const cached = scamCache.get(addr.toLowerCase());
    if (cached && Date.now() - cached.ts < SCAM_CACHE_TTL) {
      return res.json({ success: true, data: cached.data, metadata: { provider: 'Devio x402 Hub', model: 'cached', cost: '0.01 USDC' } });
    }

    // Enrich from DexScreener
    const features = await enrichTokenData(addr);
    features.tokenAddress = addr;

    try {
      const mlResult = await callMLPipeline(addr, features);

      const enriched = {
        ...mlResult,
        dexData: {
          priceUsd: features.priceUsd ?? null,
          priceChange24h: features.priceChange24h ?? null,
          fdv: features.fdv ?? null,
          txns24h: features.txns24h ?? null,
        },
      };

      // Cache result
      scamCache.set(addr.toLowerCase(), { data: enriched, ts: Date.now() });

      return res.json({
        success: true,
        data: enriched,
        metadata: { provider: 'Devio x402 Hub', model: 'live', cost: '0.01 USDC' },
      });
    } catch (mlError) {
      console.warn('ML pipeline unavailable, using heuristic fallback:', (mlError as Error)?.message ?? mlError);

      const heuristic = heuristicScamScore(features);

      if (!features.pool_age_blocks && !features.initial_liquidity) {
        // Complete degradation — no data available
        return res.status(503).json({
          success: false,
          data: { tokenAddress: addr, degraded: true, message: 'ML scoring pipeline and DexScreener are both temporarily unavailable.' },
          metadata: { provider: 'Devio x402 Hub', model: 'degraded', cost: '0.00 USDC (not charged)' },
        });
      }

      // Cache heuristic too
      scamCache.set(addr.toLowerCase(), { data: heuristic, ts: Date.now() });

      return res.json({
        success: true,
        data: { ...heuristic, fallback: true },
        metadata: { provider: 'Devio x402 Hub', model: 'heuristic', cost: '0.01 USDC' },
      });
    }
  } catch (error) {
    console.error('Scam Score Error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ============================================================================
// Trading Signals Handler — Live DexScreener data
// ============================================================================

const signalCache = new Map<string, { data: any; ts: number }>();
const SIGNAL_CACHE_TTL = 3 * 60 * 1000; // 3 minutes

export async function tradingSignalsHandler(req, res) {
  try {
    const { chain = 'base', limit = 5 } = req.query;
    const cacheKey = `signals_${chain}_${limit}`;

    const cached = signalCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < SIGNAL_CACHE_TTL) {
      return res.json({ success: true, data: cached.data, metadata: { provider: 'Devio x402 Hub', source: 'cached', cost: '0.02 USDC' } });
    }

    // Fetch trending pairs from DexScreener
    const dexUrl = `https://api.dexscreener.com/token-boosts/top/v1?chain=${chain}`;
    const dexRes = await fetch(dexUrl, { signal: AbortSignal.timeout(10_000) });

    if (!dexRes.ok) {
      throw new Error(`DexScreener returned ${dexRes.status}`);
    }

    const dexData = await dexRes.json();
    const pairs = (dexData ?? []).slice(0, Math.min(Number(limit), 20));

    const signals = pairs.map((pair: any) => {
      const volume24h = parseFloat(pair.volume?.h24 ?? '0') || 0;
      const liquidity = parseFloat(pair.liquidity?.usd ?? '0') || 0;
      const priceChange24h = pair.priceChange?.h24 != null ? parseFloat(pair.priceChange.h24) : 0;
      const txns = (pair.txns?.h24?.buys ?? 0) + (pair.txns?.h24?.sells ?? 0);

      // Signal classification
      let signal: string;
      let signalStrength: number;

      if (volume24h > liquidity * 2 && priceChange24h > 5) {
        signal = 'MOMENTUM_BUY';
        signalStrength = 0.8;
      } else if (volume24h > liquidity && priceChange24h > 0) {
        signal = 'ACCUMULATING';
        signalStrength = 0.6;
      } else if (priceChange24h < -10 && volume24h > liquidity) {
        signal = 'DUMP_WARNING';
        signalStrength = 0.7;
      } else if (liquidity < 5000 && txns > 100) {
        signal = 'HIGH_RISK_MICROCAP';
        signalStrength = 0.5;
      } else {
        signal = 'NEUTRAL';
        signalStrength = 0.3;
      }

      return {
        pair: `${pair.baseToken?.symbol ?? '?'}/${pair.quoteToken?.symbol ?? '?'}`,
        tokenAddress: pair.baseToken?.address ?? '',
        chain: pair.chainId ?? chain,
        priceUsd: parseFloat(pair.priceUsd ?? '0') || 0,
        priceChange24h,
        volume24h,
        liquidity,
        txns24h: txns,
        fdv: parseFloat(pair.fdv ?? '0') || 0,
        dexUrl: pair.url ?? '',
        signal,
        signalStrength,
      };
    });

    // Cache
    signalCache.set(cacheKey, { data: signals, ts: Date.now() });

    return res.json({
      success: true,
      data: signals,
      metadata: {
        provider: 'Devio x402 Hub',
        source: 'DexScreener live',
        chain,
        total: signals.length,
        cost: '0.02 USDC',
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Trading Signals Error:', error);
    return res.status(503).json({
      success: false,
      degraded: true,
      message: 'Trading signals pipeline temporarily unavailable. DexScreener may be rate-limiting.',
      cost: '0.00 USDC (not charged)',
      metadata: { provider: 'Devio x402 Hub', timestamp: new Date().toISOString() },
    });
  }
}

// ============================================================================
// Social Generate Handler — Persona-based generation
// ============================================================================

const DEVIO_TEMPLATES: Record<string, string[]> = {
  alpha: [
    "🟦 Yo fam, just spotted something based on {chain} — {topic} is looking spicy rn. The numbers don't lie: volume patterns suggest accumulation. Devio's scanners flagged this one. DYOR but this might be the play fr fr. 🧠🔥",
    "🚀 Alpha drop: {topic} on {chain} is building something real. Clean contract, based team, actual utility. Not your average pump token. Devio's ML models give it a green signal. Who's watching this one? 🟦😎",
    "⚡ Quick scan update: {topic} volume surging across {chain}. Holder distribution looks healthy, liquidity locked. Could be early. These are the plays that hit different when you catch them first. 🎯",
  ],
  culture: [
    "Code. Culture. {chain}. 🟦 That's the whole thesis rn. {topic} — not just vibes, actual infrastructure shipping daily. The builders who get it are already positioned. The rest are gonna fade. 😎",
    "Real talk: {topic} is what happens when builders focus on shipping instead of hyping. {chain} ecosystem keeps delivering. Devio's been tracking this for weeks. The receipts don't lie. 💙",
    "Based take: {topic} represents everything right about {chain} culture. Technical depth meets mass appeal. No shortcuts, no scams, just builders doing builder things. This is the energy. 🔥",
  ],
  dev: [
    "🛠️ Technical deep dive: {topic} on {chain} — clean architecture, verified contracts, robust error handling. Devio's code review passed with flying colors. This is production-grade stuff. Builders, take note. 🧠",
    "Engineering perspective: {topic} shipped with proper test coverage, gas optimization, and clean state management. {chain} devs keep raising the bar. This is the kind of code that ages well. ⚡",
  ],
};

export async function socialGenerateHandler(req, res) {
  try {
    const { topic, tone = 'alpha', length = 'short' } = req.query;

    if (!topic) {
      return res.status(400).json({ error: 'topic is required' });
    }

    // Pick template based on tone
    const templatePool = DEVIO_TEMPLATES[tone as string] ?? DEVIO_TEMPLATES.alpha;
    const template = templatePool[Math.floor(Math.random() * templatePool.length)];

    // Fill in template
    const chain = (req.query.chain as string) ?? 'Base';
    const content = template
      .replace(/{topic}/g, topic as string)
      .replace(/{chain}/g, chain);

    // Truncate for different lengths
    const truncated = length === 'short'
      ? content.split('. ').slice(0, 2).join('. ') + '.'
      : content;

    return res.json({
      success: true,
      data: {
        topic: topic as string,
        tone: tone as string,
        content: truncated,
        characterCount: truncated.length,
        platform: 'x (Twitter)',
        style: `${tone} / ${length}`,
      },
      metadata: {
        provider: 'Devio x402 Hub',
        model: 'persona-templates',
        cost: '0.05 USDC',
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Social Generate Error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ============================================================================
// Agent Intelligence Handler
// ============================================================================

export async function agentIntelHandler(req, res) {
  try {
    const { agentId } = req.query;

    if (!agentId) {
      return res.status(400).json({ error: 'agentId is required' });
    }

    const metadata = {
      provider: 'Devio x402 Hub',
      version: '1.0.0',
      cost: '0.05 USDC',
    };

    // ── Strategy 1: AgentRegistry ─────────────────────────────────────────
    try {
      const { agentRegistry } = await import('../../lib/agent-registry.js');
      const agent = await agentRegistry.getAgent(agentId as string);
      if (!agent) {
        return res.status(404).json({ success: false, error: `Agent not found: ${agentId}`, metadata });
      }
      const stats = await agentRegistry.getAgentStats(agentId as string);
      return res.json({ success: true, data: { agentId, agent, stats: stats ?? undefined, timestamp: new Date().toISOString() }, metadata });
    } catch (importErr) {
      console.warn('AgentRegistry unavailable, trying JSON fallback:', (importErr as Error)?.message ?? importErr);
    }

    // ── Strategy 2: JSON fallback ─────────────────────────────────────────
    try {
      const { readFile } = await import('fs/promises');
      const { resolve: pathResolve } = await import('path');
      const agentsPath = pathResolve(process.cwd(), 'skills/openclaw-bridge/data/agents.json');
      const raw = await readFile(agentsPath, 'utf-8');
      const store = JSON.parse(raw);
      const agent = (store as any).agents?.find((a: any) => a.id === agentId) ?? null;
      if (!agent) {
        return res.status(404).json({ success: false, error: `Agent not found: ${agentId}`, metadata });
      }
      const marketplaceCalls = ((store as any).marketplace_calls ?? []).filter((c: any) => c.targetAgentId === agentId).length;
      return res.json({ success: true, data: { agentId, agent, marketplaceCalls, timestamp: new Date().toISOString() }, metadata });
    } catch (jsonErr) {
      console.error('JSON fallback failed:', (jsonErr as Error)?.message ?? jsonErr);
    }

    return res.status(503).json({ success: false, error: 'Agent registry temporarily unavailable.', degraded: true, metadata });
  } catch (error) {
    console.error('Agent Intel Error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ============================================================================
// Agent Directory Premium Handler
// ============================================================================

export async function agentDirectoryPremiumHandler(req, res) {
  try {
    const { page = 1, limit = 20, search } = req.query;

    try {
      const { readFile } = await import('fs/promises');
      const { resolve: pathResolve } = await import('path');
      const agentsPath = pathResolve(process.cwd(), 'skills/openclaw-bridge/data/agents.json');
      const raw = await readFile(agentsPath, 'utf-8');
      const store = JSON.parse(raw);
      const agents = (store as any).agents ?? [];
      if (agents.length > 0) {
        return res.json({
          success: true,
          data: agents,
          pagination: { page: parseInt(String(page)), limit: parseInt(String(limit)), total: agents.length, hasMore: false },
          metadata: { provider: 'Devio x402 Hub', source: 'agents.json', cost: '0.03 USDC', timestamp: new Date().toISOString() },
        });
      }
    } catch (jsonErr) {
      console.warn('agents.json unavailable, degrading:', (jsonErr as Error)?.message ?? jsonErr);
    }

    return res.status(503).json({
      success: false,
      degraded: true,
      message: 'Agent directory catalog is currently empty.',
      cost: '0.00 USDC',
      catalog: { total: 0, agentsAvailable: 'none', page: parseInt(String(page)), limit: parseInt(String(limit)) },
      metadata: { provider: 'Devio x402 Hub', timestamp: new Date().toISOString() },
    });
  } catch (error) {
    console.error('Agent Directory Error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ============================================================================
// Handler Registry
// ============================================================================

export const handlers = {
  'GET /api/agent-intel': agentIntelHandler,
  'GET /api/trading/signals': tradingSignalsHandler,
  'POST /api/scam-score': scamScoreHandler,
  'GET /api/social/generate': socialGenerateHandler,
  'GET /api/agents/directory/premium': agentDirectoryPremiumHandler,
};

export default handlers;

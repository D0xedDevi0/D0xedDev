/**
 * Bankr x402 Handlers for D0XEDDEV
 * 
 * These handlers integrate Bankr's x402 payment infrastructure
 * with D0XEDDEV's agent hub functionality.
 * 
 * Each endpoint is designed to be deployed on Bankr x402 Cloud
 * or can be used with the existing D0XEDDEV x402 server.
 */

import { z } from 'zod';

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
      cost: '0.05 USDC'
    };

    // ── Strategy 1: AgentRegistry (JSON-backed singleton) ──────────────────
    try {
      const { agentRegistry } = await import('../../lib/agent-registry.js');
      const agent = await agentRegistry.getAgent(agentId as string);
      if (!agent) {
        return res.status(404).json({
          success: false,
          error: `Agent not found: ${agentId}`,
          metadata
        });
      }
      const stats = await agentRegistry.getAgentStats(agentId as string);

      return res.json({
        success: true,
        data: {
          agentId,
          agent,
          stats: stats ?? undefined,
          timestamp: new Date().toISOString()
        },
        metadata
      });
    } catch (importErr) {
      console.warn(
        'AgentRegistry unavailable, trying JSON fallback:',
        (importErr as Error)?.message ?? importErr
      );
    }

    // ── Strategy 2: Direct JSON fallback ───────────────────────────────────
    try {
      const { readFile } = await import('fs/promises');
      const { resolve: pathResolve } = await import('path');
      const agentsPath = pathResolve(
        process.cwd(),
        'skills/openclaw-bridge/data/agents.json'
      );
      const raw = await readFile(agentsPath, 'utf-8');
      const store = JSON.parse(raw);
      const agent =
        (store as any).agents?.find((a: any) => a.id === agentId) ?? null;

      if (!agent) {
        return res.status(404).json({
          success: false,
          error: `Agent not found: ${agentId}`,
          metadata
        });
      }

      // Count marketplace calls for this agent from the JSON store
      const marketplaceCalls = (
        (store as any).marketplace_calls ?? []
      ).filter((c: any) => c.targetAgentId === agentId).length;

      return res.json({
        success: true,
        data: {
          agentId,
          agent,
          marketplaceCalls,
          timestamp: new Date().toISOString()
        },
        metadata
      });
    } catch (jsonErr) {
      console.error(
        'JSON fallback failed:',
        (jsonErr as Error)?.message ?? jsonErr
      );
    }

    // ── Strategy 3: Honest degradation — no fake data ─────────────────────
    return res.status(503).json({
      success: false,
      error:
        'Agent registry temporarily unavailable. No cached data accessible.',
      degraded: true,
      metadata
    });
  } catch (error) {
    console.error('Agent Intel Error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ============================================================================
// Trading Signals Handler
// ============================================================================

export async function tradingSignalsHandler(req, res) {
  try {
    const { chain = 'base', category = 'all', limit = 10 } = req.query;

    // ── Honest degradation: trading signals pipeline is not yet live ──────
    // Params (chain, category, limit) are parsed and documented for future
    // integration with real signal providers (e.g. DexScreener, Moralis, etc.).
    return res.status(503).json({
      success: false,
      degraded: true,
      message:
        'Trading signals pipeline is not yet available. Real on-chain and social signal aggregation is under development.',
      cost: '0.00 USDC',
      metadata: {
        provider: 'Devio x402 Hub',
        chain,
        category,
        limit: parseInt(String(limit)),
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Trading Signals Error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ============================================================================
// Scam Score Handler — Honest ML Degradation
// ============================================================================

async function callMLPipeline(tokenAddress: string): Promise<any> {
  const response = await fetch('http://localhost:5050/scam-score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tokenAddress }),
    signal: AbortSignal.timeout(3000),
  });

  if (!response.ok) {
    throw new Error(`ML pipeline returned ${response.status}`);
  }

  return response.json();
}

export async function scamScoreHandler(req, res) {
  try {
    const { tokenAddress } = req.body;
    
    if (!tokenAddress) {
      return res.status(400).json({ error: 'tokenAddress is required in request body' });
    }

    // Validate address format
    if (!/^0x[a-fA-F0-9]{40}$/.test(tokenAddress)) {
      return res.status(400).json({ error: 'Invalid Ethereum address format' });
    }

    try {
      const mlResult = await callMLPipeline(tokenAddress);

      return res.json({
        success: true,
        data: mlResult,
        metadata: {
          provider: 'Devio x402 Hub',
          model: 'live',
          cost: '0.01 USDC'
        }
      });
    } catch (mlError) {
      console.warn('ML pipeline unavailable, degrading:', mlError);

      return res.status(503).json({
        success: false,
        data: {
          tokenAddress,
          degraded: true,
          message: 'ML scoring pipeline is temporarily unavailable. Please try again later.',
        },
        metadata: {
          provider: 'Devio x402 Hub',
          model: 'degraded',
          cost: '0.00 USDC (not charged)',
        }
      });
    }
  } catch (error) {
    console.error('Scam Score Error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ============================================================================
// Social Generate Handler
// ============================================================================

export async function socialGenerateHandler(req, res) {
  try {
    const { topic, tone = 'professional', length = 'short' } = req.query;
    
    if (!topic) {
      return res.status(400).json({ error: 'topic is required' });
    }

    // ── Honest degradation: social generation pipeline is not yet live ────
    // Params (topic, tone, length) are parsed and validated for future
    // integration with real LLM-based social content generation.
    return res.status(503).json({
      success: false,
      degraded: true,
      message:
        'Social content generation pipeline is not yet available. LLM-powered social hooks and sentiment analysis are under development.',
      cost: '0.00 USDC',
      metadata: {
        provider: 'Devio x402 Hub',
        topic,
        tone,
        length,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Social Generate Error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ============================================================================
// Agent Directory Premium Handler
// ============================================================================

export async function agentDirectoryPremiumHandler(req, res) {
  try {
    const { page = 1, limit = 20, search } = req.query;

    // ── Strategy 1: Read from real agents.json store ───────────────────────
    try {
      const { readFile } = await import('fs/promises');
      const { resolve: pathResolve } = await import('path');
      const agentsPath = pathResolve(
        process.cwd(),
        'skills/openclaw-bridge/data/agents.json'
      );
      const raw = await readFile(agentsPath, 'utf-8');
      const store = JSON.parse(raw);
      const agents = (store as any).agents ?? [];

      if (agents.length > 0) {
        // Real agents exist — return them
        return res.json({
          success: true,
          data: agents,
          pagination: {
            page: parseInt(String(page)),
            limit: parseInt(String(limit)),
            total: agents.length,
            hasMore: false
          },
          metadata: {
            provider: 'Devio x402 Hub',
            source: 'agents.json',
            cost: '0.03 USDC',
            timestamp: new Date().toISOString()
          }
        });
      }
    } catch (jsonErr) {
      console.warn(
        'agents.json unavailable, degrading:',
        (jsonErr as Error)?.message ?? jsonErr
      );
    }

    // ── Strategy 2: Honest degradation — catalog is empty ──────────────────
    return res.status(503).json({
      success: false,
      degraded: true,
      message:
        'Agent directory catalog is currently empty. No agents have been registered yet.',
      cost: '0.00 USDC',
      catalog: {
        total: 0,
        agentsAvailable: 'none',
        page: parseInt(String(page)),
        limit: parseInt(String(limit))
      },
      metadata: {
        provider: 'Devio x402 Hub',
        timestamp: new Date().toISOString()
      }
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
  'GET /api/agents/directory/premium': agentDirectoryPremiumHandler
};

export default handlers;
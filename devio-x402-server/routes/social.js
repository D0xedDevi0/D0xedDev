import { Router } from 'express';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { readFile } from 'fs/promises';
import { verifyMessage } from 'ethers';
import { checkRateLimit } from '../middleware/rate-limit.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const router = Router();

const POSTED_TWEETS_PATH = resolve(__dirname, '../../skills/social-engine/data/posted-tweets.json');

function engagementScore(engagement) {
  return (engagement?.likes ?? 0) + (engagement?.retweets ?? 0) * 2;
}

// GET /api/social/analytics — x402-gated at 0.02 USDC
router.get('/social/analytics', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  try {
    const raw = await readFile(POSTED_TWEETS_PATH, 'utf-8');
    const posts = JSON.parse(raw);

    const now = Date.now();
    const oneDayAgo = now - 24 * 60 * 60 * 1000;
    const oneWeekAgo = now - 7 * 24 * 60 * 60 * 1000;

    const posts24h = posts.filter((p) => new Date(p.postedAt).getTime() >= oneDayAgo);
    const posts7d = posts.filter((p) => new Date(p.postedAt).getTime() >= oneWeekAgo);

    // Style breakdown
    const styleBreakdown = {};
    for (const p of posts) {
      styleBreakdown[p.style] = (styleBreakdown[p.style] ?? 0) + 1;
    }

    // Top posts by engagement (if engagement data available)
    const topPosts = posts
      .filter((p) => p.engagement)
      .sort((a, b) => engagementScore(b.engagement) - engagementScore(a.engagement))
      .slice(0, 5)
      .map(({ learningPromptContext, schedulePromptContext, ...safePost }) => safePost);

    // Hourly distribution
    const hourlyDistribution = new Array(24).fill(0);
    for (const p of posts) {
      const hour = new Date(p.postedAt).getUTCHours();
      hourlyDistribution[hour]++;
    }

    const mostActiveHour = hourlyDistribution.indexOf(Math.max(...hourlyDistribution));

    res.json({
      status: 'success',
      message: '📊 Payment verified! Social analytics unlocked.',
      data: {
        timestamp: new Date().toISOString(),
        overview: {
          totalPosts: posts.length,
          posts24h: posts24h.length,
          posts7d: posts7d.length,
          dryRunPosts: posts.filter((p) => p.dryRun).length,
          livePosts: posts.filter((p) => !p.dryRun).length,
        },
        styleBreakdown,
        topPosts,
        postingPatterns: {
          hourlyDistribution,
          mostActiveHour,
          averagePostsPerDay: posts7d.length / 7,
        },
      },
    });
  } catch {
    res.json({
      status: 'success',
      message: '📊 Payment verified! Social analytics unlocked.',
      data: {
        timestamp: new Date().toISOString(),
        overview: { totalPosts: 0, posts24h: 0, posts7d: 0, dryRunPosts: 0, livePosts: 0 },
        styleBreakdown: {},
        topPosts: [],
        postingPatterns: { hourlyDistribution: new Array(24).fill(0), mostActiveHour: 0, averagePostsPerDay: 0 },
      },
    });
  }
});

// GET /api/social/generate — x402-gated at 0.05 USDC
// Generates a tweet using the D0xedDev content engine without posting it
router.get('/social/generate', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }

  const topic = String(req.query.topic || 'Base L2 ecosystem growth');
  const style = String(req.query.style || 'alpha');

  const validStyles = ['shitpost', 'alpha', 'scam-alert', 'community'];
  if (!validStyles.includes(style)) {
    return res.status(400).json({
      status: 'error',
      message: `Invalid style. Must be one of: ${validStyles.join(', ')}`,
    });
  }

  try {
    // Dynamically import to avoid loading the LLM router at startup
    const { generateTweet } = await import('../../skills/social-engine/scripts/content-generator.js');
    const result = await generateTweet(topic, style);

    if (!result) {
      return res.status(422).json({
        status: 'error',
        message: 'Content safety filter blocked the generated tweet. Try a different topic.',
      });
    }

    res.json({
      status: 'success',
      message: '✍️ Payment verified! Tweet generated.',
      data: {
        text: result.text,
        topic,
        style,
        charCount: result.text.length,
        generatedAt: new Date().toISOString(),
        note: 'This tweet was NOT posted. Use the social engine to post it.',
      },
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Content generation failed.', detail: err.message });
  }
});

// ─── Admin auth helper ────────────────────────────────────────────────────────

const REPLAY_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

function verifyAdminSignature(signature, timestamp, action) {
  const adminWallet = process.env.ADMIN_WALLET;
  if (!adminWallet) return { valid: false, reason: 'ADMIN_WALLET not configured.' };

  if (!signature || !timestamp) return { valid: false, reason: 'Missing signature or timestamp.' };

  if (typeof signature !== 'string' || !/^0x[0-9a-fA-F]+$/.test(signature)) {
    return { valid: false, reason: 'Invalid signature format.' };
  }

  const ts = typeof timestamp === 'number' ? timestamp : Number(timestamp);
  if (Number.isNaN(ts)) return { valid: false, reason: 'Invalid timestamp.' };

  const now = Date.now();
  if (ts > now) return { valid: false, reason: 'Timestamp cannot be in the future.' };

  const age = now - ts;
  if (age > REPLAY_WINDOW_MS) return { valid: false, reason: 'Timestamp expired (replay protection).' };

  try {
    const message = `d0xeddev-social-admin:${action}:${timestamp}`;
    const recovered = verifyMessage(message, signature);
    if (recovered.toLowerCase() !== adminWallet.toLowerCase()) {
      return { valid: false, reason: 'Signature does not match ADMIN_WALLET.' };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'Invalid signature.' };
  }
}

function isSocialRuntimeUnavailable(err) {
  const message = err instanceof Error ? err.message : String(err ?? '');
  return err?.code === 'ERR_MODULE_NOT_FOUND'
    || /Cannot find module .*skills\/social-engine\/scripts\//.test(message);
}

function degradedSocialStatus(detail) {
  return {
    status: 'degraded',
    message: 'Social runtime modules are unavailable; public status is fail-closed.',
    data: {
      timestamp: new Date().toISOString(),
      degraded: true,
      reason: 'social_runtime_unavailable',
      detail,
      killSwitch: {
        killed: true,
        killedAt: null,
        failClosed: true,
      },
      circuitBreaker: {
        tripped: true,
        consecutiveBlocks: 0,
        threshold: 5,
        trippedAt: null,
        failClosed: true,
      },
      posting: {
        totalPosts: 0,
        lastPostAt: null,
      },
    },
  };
}

// POST /api/social/kill — wallet-gated kill switch activation
router.post('/social/kill', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }

  const { signature, timestamp } = req.body ?? {};
  const auth = verifyAdminSignature(signature, timestamp, 'kill');
  if (!auth.valid) {
    return res.status(403).json({ status: 'error', message: auth.reason });
  }

  try {
    const { killSwitch } = await import('../../skills/social-engine/scripts/kill-switch.js');
    await killSwitch.kill();
    const status = await killSwitch.getStatus();
    res.json({ status: 'success', message: '🛑 Kill switch activated.', data: status });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Failed to activate kill switch.', detail: err.message });
  }
});

// POST /api/social/revive — wallet-gated kill switch deactivation + circuit breaker reset
router.post('/social/revive', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }

  const { signature, timestamp } = req.body ?? {};
  const auth = verifyAdminSignature(signature, timestamp, 'revive');
  if (!auth.valid) {
    return res.status(403).json({ status: 'error', message: auth.reason });
  }

  try {
    const { killSwitch } = await import('../../skills/social-engine/scripts/kill-switch.js');
    const { circuitBreaker } = await import('../../skills/social-engine/scripts/circuit-breaker.js');
    await killSwitch.revive();
    await circuitBreaker.reset();
    const ksStatus = await killSwitch.getStatus();
    const cbStatus = await circuitBreaker.getStatus();
    res.json({
      status: 'success',
      message: '✅ Kill switch deactivated, circuit breaker reset.',
      data: { killSwitch: ksStatus, circuitBreaker: cbStatus },
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Failed to revive.', detail: err.message });
  }
});

// GET /api/social/status — free endpoint for social engine health
router.get('/social/status', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }

  try {
    const { killSwitch } = await import('../../skills/social-engine/scripts/kill-switch.js');
    const { circuitBreaker } = await import('../../skills/social-engine/scripts/circuit-breaker.js');

    // Basic posting stats from the tweet log
    let postingStats = { totalPosts: 0, lastPostAt: null };
    try {
      const raw = await readFile(POSTED_TWEETS_PATH, 'utf-8');
      const posts = JSON.parse(raw);
      postingStats = {
        totalPosts: posts.length,
        lastPostAt: posts.length > 0 ? posts[posts.length - 1].postedAt : null,
      };
    } catch {
      // No tweets yet — defaults are fine
    }

    const ksStatus = await killSwitch.getStatus();
    const cbStatus = await circuitBreaker.getStatus();

    res.json({
      status: 'success',
      data: {
        timestamp: new Date().toISOString(),
        killSwitch: ksStatus,
        circuitBreaker: cbStatus,
        posting: postingStats,
      },
    });
  } catch (err) {
    if (isSocialRuntimeUnavailable(err)) {
      return res.status(200).json(degradedSocialStatus(err.message));
    }

    res.status(500).json({ status: 'error', message: 'Failed to fetch status.', detail: err.message });
  }
});

export default router;

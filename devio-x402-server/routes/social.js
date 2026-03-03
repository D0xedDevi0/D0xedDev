import { Router } from 'express';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { readFile } from 'fs/promises';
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
      .slice(0, 5);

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

export default router;

import { Router } from 'express';
import { readFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import prisma from '../lib/prisma.js';
import { checkRateLimit } from '../middleware/rate-limit.js';
import { verifyAdmin } from '../middleware/admin-auth.js';
import { networkConfig } from '../config.js';

const router = Router();
const __dirname = dirname(fileURLToPath(import.meta.url));
const SOCIAL_DATA_DIR = resolve(__dirname, '../../skills/social-engine/data');
const POSTED_TWEETS_PATH = resolve(SOCIAL_DATA_DIR, 'posted-tweets.json');
const ENGAGEMENT_LOG_PATH = resolve(SOCIAL_DATA_DIR, 'engagement-log.json');
const PERFORMANCE_MEMORY_PATH = resolve(SOCIAL_DATA_DIR, 'performance-memory.json');
const WATCHLIST_PATH = resolve(SOCIAL_DATA_DIR, 'watchlist.json');
const KILL_SWITCH_PATH = resolve(SOCIAL_DATA_DIR, 'kill-switch.json');
const CIRCUIT_BREAKER_PATH = resolve(SOCIAL_DATA_DIR, 'circuit-breaker.json');

async function readJsonFile(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf-8'));
  } catch {
    return fallback;
  }
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function toTime(value) {
  const time = new Date(value ?? 0).getTime();
  return Number.isFinite(time) ? time : 0;
}

function summarizeRecent(items, timestampKey, windowMs) {
  const cutoff = Date.now() - windowMs;
  return items.filter((item) => toTime(item[timestampKey]) >= cutoff);
}

function flattenWatchlistHandles(watchlist) {
  const lanes = watchlist?.lanes && typeof watchlist.lanes === 'object' ? watchlist.lanes : {};
  const handles = Object.values(lanes).flatMap((lane) => Array.isArray(lane?.handles) ? lane.handles : []);
  return Array.from(new Set(handles.map((handle) => String(handle).replace(/^@/, '').trim()).filter(Boolean)));
}

function engagementTypeCounts(log) {
  return log.reduce((acc, entry) => {
    const type = entry?.type || 'unknown';
    acc[type] = (acc[type] ?? 0) + 1;
    return acc;
  }, {});
}

// GET /api/admin/social/metrics — Cody/Scott private social metrics dashboard
router.get('/admin/social/metrics', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  const auth = verifyAdmin(req, res);
  if (!auth.valid) return;

  try {
    const [postsRaw, engagementRaw, performanceMemory, watchlist, killSwitch, circuitBreaker] = await Promise.all([
      readJsonFile(POSTED_TWEETS_PATH, []),
      readJsonFile(ENGAGEMENT_LOG_PATH, []),
      readJsonFile(PERFORMANCE_MEMORY_PATH, {}),
      readJsonFile(WATCHLIST_PATH, {}),
      readJsonFile(KILL_SWITCH_PATH, {}),
      readJsonFile(CIRCUIT_BREAKER_PATH, {}),
    ]);

    const posts = asArray(postsRaw);
    const engagementLog = asArray(engagementRaw);
    const posts24h = summarizeRecent(posts, 'postedAt', 24 * 60 * 60 * 1000);
    const posts7d = summarizeRecent(posts, 'postedAt', 7 * 24 * 60 * 60 * 1000);
    const engagement24h = summarizeRecent(engagementLog, 'timestamp', 24 * 60 * 60 * 1000);
    const engagement7d = summarizeRecent(engagementLog, 'timestamp', 7 * 24 * 60 * 60 * 1000);
    const latestPosts = posts
      .slice()
      .sort((a, b) => toTime(b.postedAt) - toTime(a.postedAt))
      .slice(0, 10)
      .map((post) => ({
        tweetId: post.tweetId,
        text: post.text,
        style: post.style,
        platform: post.platform ?? 'twitter',
        dryRun: Boolean(post.dryRun),
        postedAt: post.postedAt,
      }));
    const latestEngagement = engagementLog
      .slice()
      .sort((a, b) => toTime(b.timestamp) - toTime(a.timestamp))
      .slice(0, 10)
      .map((entry) => ({
        tweetId: entry.tweetId,
        type: entry.type,
        targetTweetId: entry.targetTweetId,
        replyText: entry.replyText,
        reason: entry.reason,
        timestamp: entry.timestamp,
      }));

    res.json({
      status: 'success',
      data: {
        timestamp: new Date().toISOString(),
        social: {
          account: process.env.TWITTER_USERNAME ? `@${process.env.TWITTER_USERNAME.replace(/^@/, '')}` : '@D0xedDevi0',
          dryRun: process.env.SOCIAL_DRY_RUN !== 'false',
          schedulerEnabled: process.env.SOCIAL_ENABLE_SCHEDULED_POSTS === 'true',
          listenerEnabled: process.env.SOCIAL_ENABLE_MENTION_LISTENER !== 'false',
          pollIntervalMinutes: Number(process.env.SOCIAL_MENTION_POLL_INTERVAL_MINUTES ?? 3),
        },
        posting: {
          total: posts.length,
          live: posts.filter((p) => !p.dryRun).length,
          dryRun: posts.filter((p) => p.dryRun).length,
          posts24h: posts24h.length,
          posts7d: posts7d.length,
          lastPostAt: posts.length ? latestPosts[0]?.postedAt ?? null : null,
          latest: latestPosts,
        },
        engagement: {
          total: engagementLog.length,
          last24h: engagement24h.length,
          last7d: engagement7d.length,
          byType: engagementTypeCounts(engagementLog),
          byType24h: engagementTypeCounts(engagement24h),
          latest: latestEngagement,
        },
        safety: {
          killSwitch,
          circuitBreaker,
        },
        watchlist: {
          version: watchlist?.version ?? null,
          updatedAt: watchlist?.updatedAt ?? null,
          lanes: watchlist?.lanes ?? {},
          handles: flattenWatchlistHandles(watchlist),
          engagementPolicy: watchlist?.engagementPolicy ?? {},
        },
        learning: performanceMemory,
      },
    });
  } catch (err) {
    console.error('GET /api/admin/social/metrics error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch social metrics.' });
  }
});

// GET /api/admin/dashboard — aggregated stats overview
router.get('/admin/dashboard', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  const auth = verifyAdmin(req, res);
  if (!auth.valid) return;

  try {
    const [totalAgents, activeAgents, inactiveAgents, tasksByStatus, recentTasks, recentAgents] = await Promise.all([
      prisma.agent.count(),
      prisma.agent.count({ where: { status: 'active' } }),
      prisma.agent.count({ where: { status: 'inactive' } }),
      prisma.task.groupBy({ by: ['status'], _count: { id: true } }),
      prisma.task.findMany({
        take: 10,
        orderBy: { created_at: 'desc' },
        include: { assigned_agent: { select: { id: true, name: true } } },
      }),
      prisma.agent.findMany({
        take: 5,
        orderBy: { created_at: 'desc' },
        select: { id: true, name: true, status: true, capabilities: true, created_at: true },
      }),
    ]);

    const taskCounts = {};
    for (const row of tasksByStatus) {
      taskCounts[row.status] = row._count.id;
    }

    res.json({
      status: 'success',
      data: {
        agents: { total: totalAgents, active: activeAgents, inactive: inactiveAgents },
        tasks: taskCounts,
        recentTasks,
        recentAgents,
        uptime: process.uptime(),
        network: networkConfig,
      },
    });
  } catch (err) {
    console.error('GET /api/admin/dashboard error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch dashboard data.' });
  }
});

// GET /api/admin/tasks — full task list with handoff chains (no x402 gate)
router.get('/admin/tasks', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  const auth = verifyAdmin(req, res);
  if (!auth.valid) return;

  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const where = {};
    if (req.query.status) where.status = req.query.status;
    if (req.query.capability) where.capability_required = req.query.capability;
    if (req.query.agent_id) where.assigned_agent_id = req.query.agent_id;

    const [tasks, total] = await Promise.all([
      prisma.task.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        include: { assigned_agent: true },
      }),
      prisma.task.count({ where }),
    ]);

    res.json({
      status: 'success',
      data: { tasks, total, page, limit, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error('GET /api/admin/tasks error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch tasks.' });
  }
});

// GET /api/admin/agents/health — health check for all active agents with endpoint URLs
router.get('/admin/agents/health', async (req, res) => {
  if (!checkRateLimit(req.ip, 10, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  const auth = verifyAdmin(req, res);
  if (!auth.valid) return;

  try {
    const agents = await prisma.agent.findMany({
      where: { status: 'active' },
      select: { id: true, name: true, endpoint_url: true },
    });

    const results = await Promise.all(
      agents.map(async (agent) => {
        if (!agent.endpoint_url) {
          return { agent_id: agent.id, name: agent.name, endpoint_url: null, reachable: null };
        }
        const start = Date.now();
        try {
          const response = await fetch(agent.endpoint_url, { signal: AbortSignal.timeout(5000) });
          return {
            agent_id: agent.id,
            name: agent.name,
            endpoint_url: agent.endpoint_url,
            reachable: response.ok,
            response_time_ms: Date.now() - start,
          };
        } catch (e) {
          return {
            agent_id: agent.id,
            name: agent.name,
            endpoint_url: agent.endpoint_url,
            reachable: false,
            response_time_ms: Date.now() - start,
            error: e.message,
          };
        }
      }),
    );

    res.json({ status: 'success', data: results });
  } catch (err) {
    console.error('GET /api/admin/agents/health error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to check agent health.' });
  }
});

// GET /api/admin/audit-log — recent multi-agent handoff activity feed
router.get('/admin/audit-log', async (req, res) => {
  if (!checkRateLimit(req.ip, 20, 60000)) {
    return res.status(429).json({ status: 'error', message: 'Too many requests.' });
  }
  const auth = verifyAdmin(req, res);
  if (!auth.valid) return;

  try {
    const tasks = await prisma.task.findMany({
      take: 50,
      orderBy: { updated_at: 'desc' },
      select: {
        id: true,
        title: true,
        status: true,
        capability_required: true,
        handoff_chain: true,
        created_at: true,
        updated_at: true,
      },
    });

    const feed = [];
    for (const task of tasks) {
      const chain = Array.isArray(task.handoff_chain) ? task.handoff_chain : [];
      for (const entry of chain) {
        feed.push({
          task_id: task.id,
          task_title: task.title,
          task_status: task.status,
          capability: task.capability_required,
          ...entry,
        });
      }
    }

    // Sort chronologically descending by timestamp if present
    feed.sort((a, b) => {
      const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return tb - ta;
    });

    res.json({ status: 'success', data: feed });
  } catch (err) {
    console.error('GET /api/admin/audit-log error:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to fetch audit log.' });
  }
});

export default router;

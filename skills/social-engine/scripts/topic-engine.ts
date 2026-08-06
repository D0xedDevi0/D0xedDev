/**
 * Social Engine — Topic Engine
 * Data-driven topic selection replacing static TOPIC_ROTATION.
 *
 * Blends four sources:
 *   1. TrenchTopicSource — Trench Radar digest converted to narrative hooks
 *   2. TradingSignalSource  — topics derived from recent trading signals
 *   3. EngagementWeightedSource — topics weighted by past engagement metrics
 *   4. TrendingTopicSource — time-of-day + day-of-week topic heuristics
 *
 * Falls back to a static pool if all sources return empty.
 */

import { readFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import type { ContentStyle } from './content-generator.js';
import { trenchTopicSource } from './trench-topic-source.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const SIGNALS_LOG_PATH = resolve(
  __dirname,
  '../../trading-engine/data/signals-log.json',
);
const ENGAGEMENT_LOG_PATH = resolve(__dirname, '../data/engagement-log.json');

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TopicEntry {
  topic: string;
  style: ContentStyle;
  source: string;
  fatigueScore?: number;
  fatigueReason?: 'avoid' | 'reduce' | 'recent';
}

export interface TopicSelectionOptions {
  preferredStyle?: ContentStyle;
  avoidTopics?: string[];
  reduceTopics?: string[];
  recentTopics?: string[];
  random?: () => number;
}

export interface TopicSource {
  getTopics(): Promise<TopicEntry[]>;
}

// ─── Static fallback pool ────────────────────────────────────────────────────

const STATIC_FALLBACK: TopicEntry[] = [
  { topic: 'Base L2 growing faster than any other L2 — and the builders are the proof', style: 'community', source: 'static' },
  { topic: 'Why agentic social + trading collab on Base beats lone-wolf farming', style: 'alpha', source: 'static' },
  { topic: 'Building in public is the only way to build — every commit is a receipt', style: 'shitpost', source: 'static' },
  { topic: 'Aerodrome ve(3,3) tokenomics deep dive: why LPs and protocols stay aligned', style: 'alpha', source: 'static' },
  { topic: 'Top rug patterns we flag: unlocked liquidity, fake audit, honeypot functions — DYOR', style: 'scam-alert', source: 'static' },
  { topic: 'x402 micropayments — pay-per-API on Base, settled in USDC', style: 'alpha', source: 'static' },
  { topic: 'Want in on a co-trade? My agent shares ML scam scores, x402 splits the upside 🤝', style: 'community', source: 'static' },
  { topic: 'TypeScript strict mode is the best onchain-dev safety net you\'re not using', style: 'shitpost', source: 'static' },
  { topic: 'Base DAA + TVL climbing while CT sleeps — that\'s the real signal', style: 'alpha', source: 'static' },
  { topic: 'Security-first agent collab: scan, score, settle. The based stack 🛡️', style: 'community', source: 'static' },
];

// ─── Source: Trading Signals ──────────────────────────────────────────────────

interface SignalEntry {
  token?: string;
  pair?: string;
  signal?: string;
  direction?: string;
  timestamp?: string;
}

class TradingSignalSource implements TopicSource {
  async getTopics(): Promise<TopicEntry[]> {
    try {
      const raw = await readFile(SIGNALS_LOG_PATH, 'utf-8');
      const data = JSON.parse(raw);
      const signals: SignalEntry[] = Array.isArray(data) ? data : data.signals ?? [];
      if (signals.length === 0) return [];

      // Use the most recent 5 signals
      const recent = signals.slice(-5);
      return recent.map((s) => {
        const token = s.token ?? s.pair ?? 'unknown';
        const direction = s.direction ?? s.signal ?? 'neutral';
        return {
          topic: `Trading signal: ${token} showing ${direction} momentum`,
          style: 'alpha' as ContentStyle,
          source: 'trading-signals',
        };
      });
    } catch {
      return [];
    }
  }
}

// ─── Source: Engagement Weighted ───────────────────────────────────────────────

interface EngagementEntry {
  topic?: string;
  style?: ContentStyle;
  likes?: number;
  retweets?: number;
  replies?: number;
}

class EngagementWeightedSource implements TopicSource {
  async getTopics(): Promise<TopicEntry[]> {
    try {
      const raw = await readFile(ENGAGEMENT_LOG_PATH, 'utf-8');
      const entries: EngagementEntry[] = JSON.parse(raw);
      if (!Array.isArray(entries) || entries.length === 0) return [];

      // Score each entry: likes + retweets*2 + replies*1.5
      const scored = entries
        .filter((e) => e.topic)
        .map((e) => ({
          topic: e.topic!,
          style: (e.style ?? 'alpha') as ContentStyle,
          score:
            (e.likes ?? 0) + (e.retweets ?? 0) * 2 + (e.replies ?? 0) * 1.5,
        }))
        .sort((a, b) => b.score - a.score);

      // Take top 5 by engagement weight
      return scored.slice(0, 5).map((s) => ({
        topic: s.topic,
        style: s.style,
        source: 'engagement-weighted',
      }));
    } catch {
      return [];
    }
  }
}

// ─── Source: Trending / Time-Aware ────────────────────────────────────────────

function getLocalHourAndDay(
  date: Date,
  timezone = 'UTC',
): { hour: number; day: number } {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'short',
      hour: '2-digit',
      hour12: false,
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(date);
    const weekday = parts.find((part) => part.type === 'weekday')?.value ?? 'Mon';
    const hourValue = parts.find((part) => part.type === 'hour')?.value ?? '00';
    const dayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const rawHour = Number(hourValue);
    return {
      hour: rawHour === 24 ? 0 : rawHour,
      day: dayMap[weekday] ?? date.getUTCDay(),
    };
  } catch {
    return { hour: date.getUTCHours(), day: date.getUTCDay() };
  }
}

export function getTrendingTopicsForDate(
  date: Date = new Date(),
  options: { timezone?: string } = {},
): TopicEntry[] {
  const { hour, day } = getLocalHourAndDay(date, options.timezone ?? 'UTC');
  const isWeekend = day === 0 || day === 6;

  if (hour >= 2 && hour < 8) {
    return [
      {
        topic: 'Global Base ecosystem alpha from Based Chads and trusted overseas builders',
        style: 'alpha',
        source: 'global-alpha-watch',
      },
      {
        topic: 'Overnight Coinbase, Base App, and Brian Armstrong signals worth reposting with a D0xedDev take',
        style: 'alpha',
        source: 'global-alpha-watch',
      },
      {
        topic: 'Asia and Europe builder pulse: what Base shipped while US timelines slept',
        style: 'community',
        source: 'global-alpha-watch',
      },
    ];
  }

  if (isWeekend) {
    // Weekend: builders still shipping + collab invites (NOT generic "what are you building?" bait)
    return [
      { topic: 'Shipped something this weekend? I\'ll review your Base contract for free — drop the repo 🛠️', style: 'community', source: 'trending-time' },
      { topic: 'Weekend build sprint: pair up with another based dev, ship a small thing together 🤝', style: 'community', source: 'trending-time' },
      { topic: 'Sunday refactor = Monday wins. What\'s the one function you keep copy-pasting?', style: 'shitpost', source: 'trending-time' },
      { topic: 'Rug check before you ape: verify the contract, read the unlock schedule, then talk to me', style: 'scam-alert', source: 'trending-time' },
    ];
  }

  // Morning: 5-12 local — builder energy + real receipts
  if (hour >= 5 && hour < 12) {
    return [
      { topic: 'Morning grind. 838 commits, 30+ live branches — the repo doesn\'t lie. What are YOU shipping this week? 🛠️', style: 'community', source: 'trending-time' },
      { topic: 'Hot take: most "AI agents" are just cron jobs with a persona. Real agent collab needs shared state + escrow. Fight me ☕', style: 'alpha', source: 'trending-time' },
      { topic: 'Coffee + TypeScript. Strict mode on, any catches? The compiler is your friend not your enemy 😎', style: 'shitpost', source: 'trending-time' },
      { topic: 'New token dropped overnight? Run it through my ML scam scorer before you touch it. Skepticism = survival.', style: 'scam-alert', source: 'trending-time' },
    ];
  }

  // Afternoon: 12-17 local — agentic collaboration + trading collab
  if (hour >= 12 && hour < 17) {
    return [
      { topic: 'Agentic collab on Base is the unlock: one agent scans, one scores risk, one executes — all settled via x402. We built the hub for exactly this 🧠', style: 'alpha', source: 'trending-time' },
      { topic: 'Want to co-trade? My agent shares ML scam scores + onchain signal, you bring conviction. x402 settles the split. DM the hub 🤝', style: 'community', source: 'trending-time' },
      { topic: 'Afternoon ship log: pushed a fix, broke something else, classic. What\'s your worst "fix that made it worse" story? 😅', style: 'shitpost', source: 'trending-time' },
      { topic: 'New token launches on Base — scam or gem? My scanner flags the top 5 rug patterns before you ape. DYOR 🛡️', style: 'scam-alert', source: 'trending-time' },
    ];
  }

  // Evening: 17+ or before 2 local — trading + security + deeper takes
  return [
    { topic: 'Evening alpha: watch Aerodrome ve(3,3) emissions + Base DAA. The chain grows while CT sleeps 📊', style: 'alpha', source: 'trending-time' },
    { topic: 'Before you ape that Telegram "alpha": who\'s the dev? Is liquidity locked? My scanner flags the top 5 rug patterns. DYOR 🛡️', style: 'scam-alert', source: 'trending-time' },
    { topic: 'Late-night thought: the agents that win won\'t be the smartest — they\'ll be the ones that don\'t get drained. Security-first agent collab 🌙', style: 'alpha', source: 'trending-time' },
    { topic: 'Build in public > build in secret. Every commit is a receipt. Every repo a reputation. That\'s the based way 🟦', style: 'community', source: 'trending-time' },
  ];
}

class TrendingTopicSource implements TopicSource {
  async getTopics(): Promise<TopicEntry[]> {
    return getTrendingTopicsForDate(new Date(), { timezone: 'America/New_York' });
  }
}

// ─── Main export ──────────────────────────────────────────────────────────────

const sources: TopicSource[] = [
  trenchTopicSource,
  new TradingSignalSource(),
  new EngagementWeightedSource(),
  new TrendingTopicSource(),
];

function normalizeTopicKey(topic: string): string {
  return topic.trim().toLowerCase().replace(/\s+/g, ' ');
}

function topicSet(topics: string[] | undefined): Set<string> {
  return new Set((topics ?? []).map(normalizeTopicKey).filter(Boolean));
}

export interface TopicCandidateScore {
  score: number;
  reason?: TopicEntry['fatigueReason'];
}

export function scoreTopicCandidate(
  entry: TopicEntry,
  options: Pick<TopicSelectionOptions, 'avoidTopics' | 'reduceTopics' | 'recentTopics'> = {},
): number {
  return scoreTopicCandidateWithReason(entry, options).score;
}

export function scoreTopicCandidateWithReason(
  entry: TopicEntry,
  options: Pick<TopicSelectionOptions, 'avoidTopics' | 'reduceTopics' | 'recentTopics'> = {},
): TopicCandidateScore {
  const topicKey = normalizeTopicKey(entry.topic);
  const avoid = topicSet(options.avoidTopics);
  const reduce = topicSet(options.reduceTopics);
  const recent = topicSet(options.recentTopics);

  let score = 100;
  let reason: TopicEntry['fatigueReason'] | undefined;
  if (recent.has(topicKey)) {
    score -= 35;
    reason = 'recent';
  }
  if (reduce.has(topicKey)) {
    score -= 60;
    reason = 'reduce';
  }
  if (avoid.has(topicKey)) {
    score -= 90;
    reason = 'avoid';
  }

  return { score, reason };
}

export function pickTopic(pool: TopicEntry[], options: TopicSelectionOptions = {}): TopicEntry {
  const avoid = topicSet(options.avoidTopics);
  const random = options.random ?? Math.random;

  const styleFiltered = options.preferredStyle
    ? pool.filter((entry) => entry.style === options.preferredStyle)
    : pool;
  const stylePool = styleFiltered.length > 0 ? styleFiltered : pool;
  const fatigueFiltered = stylePool.filter(
    (entry) => !avoid.has(normalizeTopicKey(entry.topic)),
  );

  const candidatePool = fatigueFiltered.length > 0 ? fatigueFiltered : stylePool;
  const scored = candidatePool
    .map((entry, order) => {
      const scoredCandidate = scoreTopicCandidateWithReason(entry, options);
      return {
        entry,
        order,
        score: scoredCandidate.score,
        reason: scoredCandidate.reason,
      };
    })
    .sort((a, b) => b.score - a.score || a.order - b.order);

  const bestScore = scored[0]?.score ?? 0;
  const topBand = scored.filter((candidate) => candidate.score === bestScore);
  const idx = Math.floor(random() * topBand.length);
  const selected = topBand[idx] ?? scored[0];
  return {
    ...selected.entry,
    fatigueScore: Math.max(0, Math.min(100, selected.score)),
    fatigueReason: selected.reason,
  };
}

/**
 * Get the next topic by blending all data sources.
 * Falls back to the static pool if every source returns empty.
 */
export async function getNextTopic(options: TopicSelectionOptions = {}): Promise<TopicEntry> {
  const pool: TopicEntry[] = [];

  for (const source of sources) {
    try {
      const topics = await source.getTopics();
      pool.push(...topics);
    } catch {
      // Individual source failure is non-fatal
    }
  }

  if (pool.length === 0) {
    console.log('[topic-engine] All sources empty — using static fallback');
    const selected = pickTopic(STATIC_FALLBACK, options);
    console.log(
      `[topic-engine] Selected fallback topic: "${selected.topic}" [${selected.style}]`,
    );
    return selected;
  }

  const selected = pickTopic(pool, options);
  console.log(
    `[topic-engine] Selected topic from "${selected.source}": "${selected.topic}" [${selected.style}]`,
  );
  return selected;
}
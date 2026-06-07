/**
 * Social Engine — Hyper Context
 *
 * Pure context-intake helpers for richer X replies. Network access is injectable
 * so tests and live monitor gates can stay deterministic and fail closed.
 */

export type HyperLinkStatus = "analyzed" | "needs_analysis" | "blocked" | "failed";

export interface HyperLinkAnalysis {
  url: string;
  status: HyperLinkStatus;
  title?: string;
  description?: string;
  contentType?: string;
  reason?: string;
}

export interface HyperThreadTweet {
  id: string;
  text: string;
  authorHandle?: string;
  createdAt?: string;
}

export interface HyperContextInput {
  mentionText: string;
  baseContext: string;
  threadTweets?: HyperThreadTweet[];
  linkAnalyses?: HyperLinkAnalysis[];
}

export interface AnalyzeLinksOptions {
  fetcher?: typeof fetch;
  maxLinks?: number;
  timeoutMs?: number;
}

const URL_PATTERN = /https?:\/\/[^\s<>{}`"']+/gi;
const MAX_SUMMARY_LENGTH = 180;
const MAX_THREAD_ITEMS = 6;
const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^0\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^192\.168\./,
  /^::1$/,
];

function sanitizeContextValue(input: string, maxLength = MAX_SUMMARY_LENGTH): string {
  return input
    .replace(/[\x00-\x1F\x7F]/g, " ")
    .replace(/[`{}<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function stripTrailingUrlPunctuation(url: string): string {
  let next = url.trim();
  while (/[),.!?;:\]]$/.test(next)) {
    if (next.endsWith(")") && next.includes("(")) break;
    next = next.slice(0, -1);
  }
  return next;
}

export function extractUrlsFromText(text: string): string[] {
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const match of text.matchAll(URL_PATTERN)) {
    const cleaned = stripTrailingUrlPunctuation(match[0]);
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    urls.push(cleaned);
  }
  return urls;
}

function isPrivateOrLocalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^\[|\]$/g, "");
    return PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(host));
  } catch {
    return true;
  }
}

function extractHtmlTagContent(html: string, regex: RegExp): string | undefined {
  const match = html.match(regex);
  return match?.[1]
    ? sanitizeContextValue(decodeHtmlEntities(match[1]), 180)
    : undefined;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

async function fetchWithTimeout(
  fetcher: typeof fetch,
  url: string,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetcher(url, {
      headers: {
        accept: "text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.1",
        "user-agent": "D0xedDev-social-engine/1.0 link-preview; no-posting",
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function analyzeLinksFromText(
  text: string,
  options: AnalyzeLinksOptions = {},
): Promise<HyperLinkAnalysis[]> {
  const urls = extractUrlsFromText(text).slice(0, options.maxLinks ?? 3);
  const fetcher = options.fetcher ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 3500;
  const analyses: HyperLinkAnalysis[] = [];

  for (const url of urls) {
    if (isPrivateOrLocalUrl(url)) {
      analyses.push({
        url,
        status: "blocked",
        reason: "private/local URL blocked from auto-fetch",
      });
      continue;
    }

    if (!fetcher) {
      analyses.push({ url, status: "needs_analysis", reason: "fetch unavailable" });
      continue;
    }

    try {
      const response = await fetchWithTimeout(fetcher, url, timeoutMs);
      const contentType = response.headers.get("content-type") ?? undefined;
      if (!response.ok) {
        analyses.push({
          url,
          status: "failed",
          contentType,
          reason: `HTTP ${response.status}`,
        });
        continue;
      }
      const body = await response.text();
      const title = extractHtmlTagContent(body, /<title[^>]*>([\s\S]*?)<\/title>/i);
      const description =
        extractHtmlTagContent(
          body,
          /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["'][^>]*>/i,
        ) ??
        extractHtmlTagContent(
          body,
          /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["'][^>]*>/i,
        );
      analyses.push({
        url,
        status: "analyzed",
        ...(title ? { title } : {}),
        ...(description ? { description } : {}),
        ...(contentType ? { contentType } : {}),
      });
    } catch (err) {
      analyses.push({
        url,
        status: "failed",
        reason: sanitizeContextValue((err as Error).message, 120) || "fetch failed",
      });
    }
  }

  return analyses;
}

export function hasUnanalyzedLinks(analyses: HyperLinkAnalysis[] | undefined): boolean {
  return (analyses ?? []).some((item) => item.status !== "analyzed");
}

export function summarizeThreadTweets(tweets: HyperThreadTweet[] | undefined): string {
  const lines = (tweets ?? [])
    .slice(-MAX_THREAD_ITEMS)
    .map((tweet) => {
      const handle = tweet.authorHandle
        ? `@${sanitizeContextValue(tweet.authorHandle.replace(/^@/, ""), 40)}`
        : "unknown";
      const text = sanitizeContextValue(tweet.text, MAX_SUMMARY_LENGTH);
      const created = tweet.createdAt ? ` (${sanitizeContextValue(tweet.createdAt, 48)})` : "";
      return `${handle}: ${text}${created}`;
    })
    .filter(Boolean);
  return lines.join(" | ");
}

function formatLinkAnalyses(analyses: HyperLinkAnalysis[] | undefined): string {
  const items = analyses ?? [];
  if (items.length === 0) {
    return "- link analysis: no URLs detected in mention text.";
  }
  const rendered = items.map((item, index) => {
    const title = item.title ? ` title: ${sanitizeContextValue(item.title, 100)}` : "";
    const description = item.description
      ? ` description: ${sanitizeContextValue(item.description, 140)}`
      : "";
    const reason = item.reason ? ` reason: ${sanitizeContextValue(item.reason, 120)}` : "";
    return `${index + 1}) ${sanitizeContextValue(item.url, 160)} status=${item.status}${title}${description}${reason}`;
  });
  const warning = hasUnanalyzedLinks(items)
    ? " HARD GATE: do not reply publicly until link analysis completes; queue for review instead of guessing."
    : " Links are analyzed; cite only title/description-backed details.";
  return `- link analysis: ${rendered.join("; ")}.${warning}`;
}

export function buildHyperContext(input: HyperContextInput): string {
  const threadSummary = summarizeThreadTweets(input.threadTweets);
  return [
    input.baseContext,
    "HYPER CONTEXT ENGINE:",
    threadSummary
      ? `- thread memory: ${threadSummary}`
      : "- thread memory: no expanded thread fetched; do not invent prior context.",
    formatLinkAnalyses(input.linkAnalyses),
    `- hyper mention text: ${sanitizeContextValue(input.mentionText, 400)}`,
  ].join("\n");
}

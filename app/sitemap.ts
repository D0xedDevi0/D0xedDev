import type { MetadataRoute } from "next";

const BASE = "https://d0xeddev.com";

/**
 * Static, publicly crawlable routes.
 *
 * Dynamic routes (/agents/[id], /learn/quests/[slug]) are deliberately omitted:
 * enumerating them here would advertise URLs that may not exist. Add them here
 * once there is a stable public index to enumerate from.
 *
 * /admin and /api/admin are excluded — see public/robots.txt.
 */
const ROUTES: Array<{ path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"] }> = [
  { path: "/", priority: 1.0, changeFrequency: "daily" },
  { path: "/agents", priority: 0.9, changeFrequency: "daily" },
  { path: "/agents/marketplace", priority: 0.8, changeFrequency: "daily" },
  { path: "/agents/register", priority: 0.7, changeFrequency: "weekly" },
  { path: "/agents/status", priority: 0.6, changeFrequency: "hourly" },
  { path: "/developers", priority: 0.9, changeFrequency: "weekly" },
  { path: "/learn/docs", priority: 0.8, changeFrequency: "weekly" },
  { path: "/learn/tools", priority: 0.7, changeFrequency: "weekly" },
  { path: "/learn/quests", priority: 0.6, changeFrequency: "weekly" },
  { path: "/token", priority: 0.8, changeFrequency: "weekly" },
  { path: "/token/distribution", priority: 0.6, changeFrequency: "monthly" },
  { path: "/token/burns", priority: 0.6, changeFrequency: "daily" },
  { path: "/token/vesting", priority: 0.5, changeFrequency: "monthly" },
  { path: "/token/governance", priority: 0.6, changeFrequency: "weekly" },
  { path: "/trading", priority: 0.7, changeFrequency: "daily" },
  { path: "/intel", priority: 0.7, changeFrequency: "daily" },
  { path: "/revenue", priority: 0.6, changeFrequency: "daily" },
  { path: "/devio", priority: 0.7, changeFrequency: "weekly" },
  { path: "/devio-trust", priority: 0.6, changeFrequency: "weekly" },
  { path: "/showcase", priority: 0.6, changeFrequency: "weekly" },
  { path: "/social", priority: 0.5, changeFrequency: "daily" },
  { path: "/not-so-based", priority: 0.5, changeFrequency: "weekly" },
  { path: "/paraswarm", priority: 0.5, changeFrequency: "weekly" },
  { path: "/helixa-signer", priority: 0.4, changeFrequency: "monthly" },
  { path: "/trump-predictor", priority: 0.4, changeFrequency: "daily" },
  { path: "/sponsors", priority: 0.4, changeFrequency: "monthly" },
  { path: "/eth-skills", priority: 0.6, changeFrequency: "weekly" },
  { path: "/tasks", priority: 0.5, changeFrequency: "daily" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return ROUTES.map(({ path, priority, changeFrequency }) => ({
    url: `${BASE}${path}`,
    lastModified,
    changeFrequency,
    priority,
  }));
}
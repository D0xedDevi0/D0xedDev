import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const schedulerSource = readFileSync("skills/social-engine/scripts/scheduler.ts", "utf-8");
const metricsSyncSource = readFileSync("skills/social-engine/scripts/social-metrics-sync.ts", "utf-8");
const socialLearningSource = readFileSync("skills/social-engine/scripts/social-learning.ts", "utf-8");
const packageJson = JSON.parse(readFileSync("package.json", "utf-8")) as {
  scripts?: Record<string, string>;
};
const qualityConfig = JSON.parse(readFileSync("tsconfig.quality.json", "utf-8")) as {
  include?: string[];
};

assert.match(
  metricsSyncSource,
  /export function buildPostedTweetMetricsSync/,
  "metrics sync should expose a pure builder for tests and callers",
);
assert.match(
  metricsSyncSource,
  /export async function syncPostedTweetMetrics/,
  "metrics sync should expose an injected async runtime helper",
);
assert.doesNotMatch(
  metricsSyncSource,
  /postTweet\(|replyToTweet\(|retweet\(|likeTweet\(|generateVisualMedia\(|PlatformRouter|executeTrade|placeOrder|privateKey/i,
  "metrics sync must not contain social write/provider/trading side-effect primitives",
);
assert.match(
  metricsSyncSource,
  /resultRecordedAt/,
  "metrics sync should mark A/B result receipts after recording to avoid duplicate writes",
);
assert.match(
  metricsSyncSource,
  /hasNonZeroMetrics/,
  "metrics sync should gate learning and A/B recording on real non-zero metrics",
);

assert.match(
  socialLearningSource,
  /fetchLiveMetrics\?: \(\) => Promise<PerformanceMemoryEntry\[] \| null \| undefined>/,
  "refreshPerformanceMemory should keep a read-only injected metrics seam",
);

assert.match(
  schedulerSource,
  /syncPostedTweetMetrics/,
  "scheduler should use the shared metrics sync helper before refreshing learning memory",
);
assert.doesNotMatch(
  schedulerSource,
  /const postedById = new Map<string, PostedTweet>/,
  "scheduler should not duplicate tweet-id mapping logic now that metrics sync owns it",
);

assert.ok(
  packageJson.scripts?.["test:social-metrics-sync"]?.includes("test-social-metrics-sync-contract.ts") &&
    packageJson.scripts?.["test:social-metrics-sync"]?.includes("test-social-metrics-sync.ts"),
  "package.json should expose contract + behavior tests for social metrics sync",
);
assert.ok(
  packageJson.scripts?.["quality:extended"]?.includes("test:social-metrics-sync"),
  "quality:extended should include social metrics sync tests",
);
assert.ok(
  packageJson.scripts?.["test:social-engine:standalone"]?.includes("test-social-learning.ts") &&
    packageJson.scripts?.["test:social-engine:standalone"]?.includes("test-social-metrics-sync.ts"),
  "standalone social-engine tests should include social learning and metrics sync",
);

const include = qualityConfig.include ?? [];
for (const expected of [
  "skills/social-engine/scripts/social-learning.ts",
  "skills/social-engine/scripts/social-metrics-sync.ts",
  "skills/social-engine/tests/test-social-learning.ts",
  "skills/social-engine/tests/test-social-metrics-sync.ts",
]) {
  assert.ok(include.includes(expected), `tsconfig.quality.json should include ${expected}`);
}

console.log("✅ Social metrics sync contract passed");

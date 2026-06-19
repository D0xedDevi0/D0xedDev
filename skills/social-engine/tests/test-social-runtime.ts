/**
 * Social Engine — Social Runtime Tests
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-social-runtime.ts
 */

import assert from "node:assert/strict";
import {
  DEFAULT_BASED_NUKEM_TELEGRAM_MODEL,
  canPollTwitterMentions,
  formatSocialRuntimeDiagnostics,
  getSocialRuntimeDiagnostics,
  hasTwitterApiDependency,
  parseEnabledPlatforms,
  resolveBasedNukemTelegramModel,
  resolveTwitterEnv,
} from "../scripts/social-runtime.js";

let passed = 0;
let failed = 0;

async function test(
  name: string,
  fn: () => void | Promise<void>,
): Promise<void> {
  try {
    await fn();
    console.log(`  ✅  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌  ${name}`);
    console.error(`       ${(err as Error).message}`);
    failed++;
  }
}

async function main(): Promise<void> {
  console.log("\n🧪  Social runtime tests\n");

  await test("resolveTwitterEnv accepts canonical and legacy X aliases", () => {
    const resolved = resolveTwitterEnv({
      X_API_KEY: "x-key",
      X_API_SECRET: "x-secret",
      X_ACCESS_TOKEN: "x-token",
      X_ACCESS_TOKEN_SECRET: "x-token-secret",
      X_BEARER_TOKEN: "x-bearer",
      X_USERNAME: "devio",
      X_USER_ID: "42",
    });

    assert.equal(resolved.apiKey, "x-key");
    assert.equal(resolved.apiSecret, "x-secret");
    assert.equal(resolved.accessToken, "x-token");
    assert.equal(resolved.accessSecret, "x-token-secret");
    assert.equal(resolved.bearerToken, "x-bearer");
    assert.equal(resolved.username, "devio");
    assert.equal(resolved.userId, "42");
    assert.equal(resolved.usesLegacyAliases, true);
  });

  await test("resolveTwitterEnv prefers canonical TWITTER_* names and supports TWITTER_ACCESS_TOKEN_SECRET alias", () => {
    const resolved = resolveTwitterEnv({
      TWITTER_API_KEY: "twitter-key",
      TWITTER_API_SECRET: "twitter-secret",
      TWITTER_ACCESS_TOKEN: "twitter-token",
      TWITTER_ACCESS_TOKEN_SECRET: "twitter-token-secret",
      TWITTER_BEARER_TOKEN: "twitter-bearer",
      TWITTER_USERNAME: "d0xeddevi0",
    });

    assert.equal(resolved.apiKey, "twitter-key");
    assert.equal(resolved.apiSecret, "twitter-secret");
    assert.equal(resolved.accessToken, "twitter-token");
    assert.equal(resolved.accessSecret, "twitter-token-secret");
    assert.equal(resolved.bearerToken, "twitter-bearer");
    assert.equal(resolved.username, "d0xeddevi0");
    assert.equal(resolved.usesLegacyAliases, false);
  });

  await test("parseEnabledPlatforms falls back to twitter and trims invalid entries", () => {
    assert.deepEqual(parseEnabledPlatforms({}), ["twitter"]);
    assert.deepEqual(
      parseEnabledPlatforms({
        SOCIAL_PLATFORMS_ENABLED: " twitter, farcaster ,invalid,moltbook ",
      }),
      ["twitter", "farcaster", "moltbook"],
    );
  });

  await test("diagnostics reflect dry-run defaults and dependency probe", () => {
    const diagnostics = getSocialRuntimeDiagnostics(
      {
        SOCIAL_DRY_RUN: "true",
        SOCIAL_PLATFORMS_ENABLED: "twitter,farcaster",
        X_BEARER_TOKEN: "bearer",
      },
      { twitterDependencyAvailable: false },
    );

    assert.equal(diagnostics.dryRun, true);
    assert.deepEqual(diagnostics.enabledPlatforms, ["twitter", "farcaster"]);
    assert.equal(diagnostics.twitter.readConfigured, true);
    assert.equal(diagnostics.twitter.writeConfigured, false);
    assert.equal(diagnostics.twitter.dependencyAvailable, false);
    assert.equal(canPollTwitterMentions(diagnostics), false);
  });

  await test("formatSocialRuntimeDiagnostics exposes the key startup facts", () => {
    const diagnostics = getSocialRuntimeDiagnostics(
      {
        SOCIAL_DRY_RUN: "false",
        SOCIAL_PLATFORMS_ENABLED: "twitter,moltbook",
        TWITTER_API_KEY: "key",
        TWITTER_API_SECRET: "secret",
        TWITTER_ACCESS_TOKEN: "token",
        TWITTER_ACCESS_SECRET: "access-secret",
        TWITTER_BEARER_TOKEN: "bearer",
        TWITTER_USERNAME: "devio",
      },
      { twitterDependencyAvailable: true, cwd: "/srv/d0xeddev" },
    );

    const lines = formatSocialRuntimeDiagnostics(diagnostics).join("\n");

    assert.match(lines, /cwd:\s*\/srv\/d0xeddev/i);
    assert.match(lines, /dry run:\s*false/i);
    assert.match(lines, /platforms:\s*twitter, moltbook/i);
    assert.match(lines, /twitter dependency:\s*ready/i);
    assert.match(lines, /twitter aliases:\s*canonical/i);
  });

  await test("hasTwitterApiDependency returns the injected probe result when provided", () => {
    assert.equal(
      hasTwitterApiDependency(() => true),
      true,
    );
    assert.equal(
      hasTwitterApiDependency(() => false),
      false,
    );
  });

  await test("resolveBasedNukemTelegramModel defaults to Claude Haiku and honors overrides", () => {
    // Default — cost-efficient Haiku when nothing is set.
    assert.equal(resolveBasedNukemTelegramModel({}), "claude-haiku-4-5");
    assert.equal(
      DEFAULT_BASED_NUKEM_TELEGRAM_MODEL,
      "claude-haiku-4-5",
    );
    // Explicit per-bot override wins.
    assert.equal(
      resolveBasedNukemTelegramModel({
        BASED_NUKEM_TELEGRAM_MODEL: "claude-opus-4-8",
      }),
      "claude-opus-4-8",
    );
    // Shared fallback applies when the per-bot var is unset.
    assert.equal(
      resolveBasedNukemTelegramModel({ BASED_NUKEM_MODEL: "deepseek/deepseek-chat" }),
      "deepseek/deepseek-chat",
    );
    // Surfaced in diagnostics for the Telegram platform.
    const diagnostics = getSocialRuntimeDiagnostics(
      { SOCIAL_PLATFORMS_ENABLED: "telegram" },
      { twitterDependencyAvailable: false },
    );
    assert.equal(diagnostics.telegram.model, "claude-haiku-4-5");
  });

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

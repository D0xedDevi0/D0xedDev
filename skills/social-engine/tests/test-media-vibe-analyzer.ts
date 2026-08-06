/**
 * Social Engine — Media Vibe Analyzer integration tests
 *
 * Run:
 *   npx tsx skills/social-engine/tests/test-media-vibe-analyzer.ts
 *
 * These exercises run fully offline against local fixtures (no X network
 * calls), so they are safe to run in CI / sandboxes. They assert the
 * objective feature extraction and vibe mapping behave on:
 *   1. A real X GIF (served as MP4) — the Bateman "sigma smirk" fixture.
 *   2. A static image (single frame, zero motion).
 *   3. Offline + alt-text-only fallback (no crash, returns usable read).
 */

import assert from "node:assert/strict";
import { analyzeMediaVibe } from "../scripts/media-vibe-analyzer.js";

let passed = 0;
let failed = 0;

async function test(
  name: string,
  fn: () => void | Promise<void>,
): Promise<void> {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    console.error(`  ✗ ${name}`);
    console.error(`    ${(e as Error).message}`);
  }
}

const GIF_FIXTURE = "/opt/data/gif_vibe/cody_reply.mp4";
const STATIC_FIXTURE = "/opt/data/gif_vibe/static_frame.png";

async function main(): Promise<void> {
  console.log("Media Vibe Analyzer tests\n");

  await test("analyzes a real X GIF (MP4 fixture) without network", async () => {
    const r = await analyzeMediaVibe({ localPath: GIF_FIXTURE });
    assert.ok(r.dimensions.width > 0 && r.dimensions.height > 0, "dimensions resolved");
    assert.ok(r.durationSec > 0, "duration resolved");
    assert.ok(r.brightness > 0, "brightness computed");
    assert.ok(typeof r.palette === "string" && r.palette !== "unknown", "palette guessed");
    assert.ok(r.shots >= 1, "shots >= 1");
    assert.ok(typeof r.vibeTag === "string", "vibeTag present");
    // Fixture is ~2.1s, low-motion — not a high-energy hype clip.
    assert.ok(r.motionScore < 0.5, `motion is low (got ${r.motionScore.toFixed(3)})`);
    assert.equal(r.altTextOnly, false, "not alt-text-only");
    console.log(
      `      → ${r.visualSummary} | tag=${r.vibeTag} motion=${r.motionScore.toFixed(3)} bright=${r.brightness} palette=${r.palette}`,
    );
  });

  await test("classifies a static image with zero motion", async () => {
    const r = await analyzeMediaVibe({ localPath: STATIC_FIXTURE, kind: "photo" });
    assert.equal(r.kind, "photo", "kind = photo");
    assert.equal(r.motionScore, 0, "static => zero motion");
    assert.equal(r.durationSec, 0, "static => zero duration");
    assert.ok(r.dimensions.width > 0, "image dimensions resolved");
    console.log(`      → ${r.visualSummary} | tag=${r.vibeTag}`);
  });

  await test("offline + alt text returns a usable read, never throws", async () => {
    const r = await analyzeMediaVibe({
      offline: true,
      altText: "A hooded figure smirking at the camera, pure sigma alpha energy, no words",
    });
    assert.equal(r.altTextOnly, true, "altTextOnly true offline");
    assert.equal(r.vibeTag, "sigma", "alt text inferred sigma tag");
    assert.ok(/alt text:/i.test(r.visualDescription), "echoes alt text");
    console.log(`      → ${r.visualDescription} | tag=${r.vibeTag}`);
  });

  await test("offline + friendly alt text maps to wholesome", async () => {
    const r = await analyzeMediaVibe({
      offline: true,
      altText: "A cat wearing sunglasses giving a thumbs up, based and friendly",
    });
    assert.equal(r.vibeTag, "wholesome", "friendly thumbs-up maps to wholesome");
    console.log(`      → ${r.visualDescription} | tag=${r.vibeTag}`);
  });

  await test("no url + no local + no alt text degrades gracefully", async () => {
    const r = await analyzeMediaVibe({ url: undefined });
    assert.equal(r.vibeTag, "unknown", "unknown when nothing to analyze");
    assert.ok(typeof r.visualDescription === "string", "still returns a string");
    console.log(`      → ${r.visualDescription}`);
  });

  await test("scam-warning alt text maps to scam_warning tag", async () => {
    const r = await analyzeMediaVibe({
      offline: true,
      altText: "WARNING: new rug pull honeypot detected, do not connect",
    });
    assert.equal(r.vibeTag, "scam_warning", "scam alt maps to scam_warning");
    console.log(`      → ${r.visualDescription} | tag=${r.vibeTag}`);
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

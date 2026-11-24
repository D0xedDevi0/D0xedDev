import { strict as assert } from "node:assert";
import {
  BASE_BLUE,
  ELECTRIC_BLUE,
  buildVisualPrompt,
  planVisualAttachment,
  resolveLaneAspectRatio,
  sanitizeVisualPromptSeed,
  type VisualPostInput,
} from "../skills/social-engine/scripts/visual-engine-plan";
import {
  normalizeTweetText,
  type GeneratedContent,
} from "../skills/social-engine/scripts/content-generator";

const samplePost: VisualPostInput = {
  text: "GM builders — shipping agent-native x402 rails on Base today.",
  style: "alpha",
  platform: "twitter",
  topic: "Base builders",
};

const prompt = buildVisualPrompt(samplePost);

assert.match(prompt, /D0xedDev/i);
assert.match(prompt, /DEVIO/i);
assert.match(prompt, /Base/i);
assert.match(prompt, new RegExp(BASE_BLUE.replace("#", "#?"), "i"));
assert.match(prompt, new RegExp(ELECTRIC_BLUE.replace("#", "#?"), "i"));
assert.match(prompt, /cyberpunk/i);
assert.match(prompt, /no financial advice/i);
assert.match(prompt, /16:9/);
assert.ok(
  prompt.length <= 900,
  "prompt should stay compact enough for image APIs",
);

const sanitized = sanitizeVisualPromptSeed(
  "private key: abc123\napi_key=secret-token\nBuild a graphic for http://bad.example",
);
assert.doesNotMatch(sanitized, /abc123|secret-token|http:\/\/bad/i);
assert.match(sanitized, /Build a graphic/);

const disabledPlan = planVisualAttachment({
  ...samplePost,
  visualEngineEnabled: false,
  falApiKeyConfigured: true,
});
assert.deepEqual(disabledPlan, {
  shouldGenerate: false,
  mode: "disabled",
  reason: "VISUAL_ENGINE_ENABLED is not true.",
});

const missingKeyPlan = planVisualAttachment({
  ...samplePost,
  visualEngineEnabled: true,
  falApiKeyConfigured: false,
});
assert.equal(missingKeyPlan.shouldGenerate, false);
assert.equal(missingKeyPlan.mode, "dry-run");
assert.match(missingKeyPlan.reason ?? "", /FAL_AI_API_KEY/i);
assert.ok(missingKeyPlan.prompt?.includes(BASE_BLUE));

const dryRunPlan = planVisualAttachment({
  ...samplePost,
  visualEngineEnabled: true,
  falApiKeyConfigured: true,
  socialDryRun: true,
});
assert.equal(dryRunPlan.shouldGenerate, false);
assert.equal(dryRunPlan.mode, "dry-run");
assert.match(dryRunPlan.reason ?? "", /dry-run/i);
assert.ok(dryRunPlan.prompt?.includes("GM builders"));

const livePlan = planVisualAttachment({
  ...samplePost,
  visualEngineEnabled: true,
  falApiKeyConfigured: true,
  socialDryRun: false,
});
assert.equal(livePlan.shouldGenerate, true);
assert.equal(livePlan.mode, "generate");
assert.equal(livePlan.aspectRatio, "landscape");
assert.equal(livePlan.platform, "twitter");
assert.ok(livePlan.prompt?.includes(ELECTRIC_BLUE));
// Aspect and the prompt line describing it must agree for every live style.
assert.equal(resolveLaneAspectRatio("alpha"), "landscape");
assert.match(buildVisualPrompt({ ...samplePost, style: "alpha" }), /16:9 landscape/);
assert.equal(resolveLaneAspectRatio("community"), "square");
assert.equal(resolveLaneAspectRatio("shitpost"), "square");
assert.equal(resolveLaneAspectRatio("scam-alert"), "square");
assert.match(buildVisualPrompt({ ...samplePost, style: "community" }), /1:1 square/);
assert.equal(resolveLaneAspectRatio("degen"), "portrait");
assert.match(buildVisualPrompt({ ...samplePost, style: "degen" }), /9:16 portrait/);

const fallbackPlan = planVisualAttachment({
  text: "",
  visualEngineEnabled: true,
  falApiKeyConfigured: true,
  socialDryRun: false,
});
assert.equal(fallbackPlan.shouldGenerate, true);
assert.match(fallbackPlan.prompt ?? "", /Based AI builder/i);

const generatedContent: GeneratedContent = {
  text: normalizeTweetText(samplePost.text) ?? samplePost.text,
  style: "alpha",
  topic: "Base builders",
  generatedAt: "2026-05-18T10:00:00.000Z",
  visualPlan: livePlan,
};
assert.equal(generatedContent.visualPlan?.mode, "generate");
assert.ok(generatedContent.visualPlan?.prompt?.includes("D0xedDev"));

const postedLogEntry = {
  id: "dry-run-twitter",
  text: generatedContent.text,
  style: generatedContent.style,
  topic: generatedContent.topic,
  source: "test",
  postedAt: generatedContent.generatedAt,
  dryRun: true,
  visualPlan: generatedContent.visualPlan,
};
assert.equal(postedLogEntry.visualPlan.mode, "generate");
assert.equal(postedLogEntry.visualPlan.aspectRatio, "landscape");

console.log("visual engine plan checks passed");

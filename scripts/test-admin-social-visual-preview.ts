import { strict as assert } from "node:assert";
import {
  buildVisualPreview,
  createVisualPreviewReceipt,
} from "../app/api/admin/social/visual-preview/visual-preview-model";

const preview = buildVisualPreview(
  {
    text: "GM builders — shipping Base-blue visual rails. api_key=SHOULD_NOT_LEAK https://secret.example/path",
    style: "cinematic alpha",
    topic: "Base x402 agents",
    platform: "twitter",
  },
  {
    env: {
      VISUAL_ENGINE_ENABLED: "true",
      SOCIAL_DRY_RUN: "true",
      FAL_AI_API_KEY: "configured-but-unused",
      VISUAL_MEDIA_PROVIDER_CALLS_ENABLED: "false",
      VISUAL_MEDIA_PROVIDER_APPROVED: "",
      VISUAL_MEDIA_MAX_IMAGES_PER_RUN: "1",
    },
    now: new Date("2026-05-18T12:00:00.000Z"),
  },
);

assert.equal(preview.mode, "preview-only");
assert.equal(preview.visualPlan.mode, "dry-run");
assert.equal(preview.visualPlan.shouldGenerate, false);
assert.equal(preview.providerCallAllowed, false);
assert.equal(preview.livePostAllowed, false);
assert.equal(preview.input.text.includes("api_key=SHOULD_NOT_LEAK"), false);
assert.equal(preview.visualPlan.prompt?.includes("SHOULD_NOT_LEAK"), false);
assert.equal(preview.visualPlan.prompt?.includes("secret.example"), false);
assert.equal(preview.visualPlan.prompt?.includes("#0052FF"), true);
assert.equal(preview.visualPlan.aspectRatio, "landscape");
assert.equal(preview.gates.socialDryRun, true);
assert.equal(preview.gates.providerCallsEnabled, false);
assert.equal(preview.gates.visualProviderApproved, false);
assert.equal(preview.mediaReadiness.planMode, "dry-run");
assert.equal(preview.mediaReadiness.previewEndpointProviderCallsEnabled, false);
assert.equal(preview.mediaReadiness.canGenerateInRuntime, false);
assert.ok(preview.mediaReadiness.requiredRuntimeGates.includes("SOCIAL_DRY_RUN=false"));
assert.ok(
  preview.mediaReadiness.requiredRuntimeGates.includes(
    "VISUAL_MEDIA_PROVIDER_CALLS_ENABLED=true",
  ),
);
assert.ok(
  preview.mediaReadiness.requiredRuntimeGates.includes(
    "VISUAL_MEDIA_PROVIDER_APPROVED=APPROVE VISUAL GENERATION",
  ),
);

const generateReadyPreview = buildVisualPreview(
  { text: "Generate-ready visual lane", platform: "twitter" },
  {
    env: {
      VISUAL_ENGINE_ENABLED: "true",
      SOCIAL_DRY_RUN: "false",
      FAL_AI_API_KEY: "configured-but-unused",
      VISUAL_MEDIA_PROVIDER_CALLS_ENABLED: "true",
      VISUAL_MEDIA_PROVIDER_APPROVED: "APPROVE VISUAL GENERATION",
      VISUAL_MEDIA_MAX_IMAGES_PER_RUN: "1",
    },
    now: new Date("2026-05-18T12:02:00.000Z"),
  },
);
assert.equal(generateReadyPreview.visualPlan.mode, "generate");
assert.equal(generateReadyPreview.providerCallAllowed, false);
assert.equal(generateReadyPreview.mediaReadiness.canGenerateInRuntime, true);
assert.equal(generateReadyPreview.mediaReadiness.requiredRuntimeGates.length, 0);
assert.equal(
  generateReadyPreview.mediaReadiness.previewEndpointProviderCallsEnabled,
  false,
);

const missingVisualProviderApprovalPreview = buildVisualPreview(
  { text: "Missing paid visual approval", platform: "twitter" },
  {
    env: {
      VISUAL_ENGINE_ENABLED: "true",
      SOCIAL_DRY_RUN: "false",
      FAL_AI_API_KEY: "configured-but-unused",
      VISUAL_MEDIA_PROVIDER_CALLS_ENABLED: "true",
      VISUAL_MEDIA_PROVIDER_APPROVED: "",
      VISUAL_MEDIA_MAX_IMAGES_PER_RUN: "1",
      SOCIAL_LIVE_POSTING_APPROVED: "APPROVE EXECUTION",
    },
  },
);
assert.equal(missingVisualProviderApprovalPreview.visualPlan.mode, "generate");
assert.equal(
  missingVisualProviderApprovalPreview.mediaReadiness.canGenerateInRuntime,
  false,
);
assert.ok(
  missingVisualProviderApprovalPreview.mediaReadiness.requiredRuntimeGates.includes(
    "VISUAL_MEDIA_PROVIDER_APPROVED=APPROVE VISUAL GENERATION",
  ),
);

const zeroBudgetPreview = buildVisualPreview(
  { text: "Zero budget visual lane", platform: "twitter" },
  {
    env: {
      VISUAL_ENGINE_ENABLED: "true",
      SOCIAL_DRY_RUN: "false",
      FAL_AI_API_KEY: "configured-but-unused",
      VISUAL_MEDIA_PROVIDER_CALLS_ENABLED: "true",
      VISUAL_MEDIA_PROVIDER_APPROVED: "APPROVE VISUAL GENERATION",
      VISUAL_MEDIA_MAX_IMAGES_PER_RUN: "0",
    },
  },
);
assert.equal(zeroBudgetPreview.mediaReadiness.canGenerateInRuntime, false);
assert.ok(
  zeroBudgetPreview.mediaReadiness.requiredRuntimeGates.includes(
    "VISUAL_MEDIA_MAX_IMAGES_PER_RUN>=1",
  ),
);

const disabledPreview = buildVisualPreview(
  { text: "No visuals yet", platform: "twitter" },
  { env: { VISUAL_ENGINE_ENABLED: "false", SOCIAL_DRY_RUN: "true" } },
);
assert.equal(disabledPreview.visualPlan.mode, "disabled");
assert.equal(disabledPreview.providerCallAllowed, false);

const receipt = createVisualPreviewReceipt(preview, {
  actor: "0xb39e7b3ff1fa1e18a2235494a0115e84ecef999e",
  note: "dashboard preview smoke",
  now: "2026-05-18T12:01:00.000Z",
});
assert.equal(receipt.action, "previewed");
assert.equal(receipt.visualPlan.mode, "dry-run");
assert.equal(receipt.providerCallAllowed, false);
assert.equal(receipt.livePostAllowed, false);
assert.equal(receipt.note, "dashboard preview smoke");

console.log("admin social visual preview checks passed");

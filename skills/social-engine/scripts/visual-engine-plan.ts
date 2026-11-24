export const BASE_BLUE = "#0052FF";
export const ELECTRIC_BLUE = "#00D4FF";

export type VisualPlatform = "twitter" | "farcaster" | "moltbook" | "telegram";
export type VisualPlanMode = "disabled" | "dry-run" | "generate";

export interface VisualPostInput {
  text: string;
  style?: string;
  platform?: VisualPlatform | string;
  topic?: string;
  visualEngineEnabled?: boolean;
  falApiKeyConfigured?: boolean;
  socialDryRun?: boolean;
}

export type AspectRatio = "landscape" | "square" | "portrait";

export interface VisualAttachmentPlan {
  shouldGenerate: boolean;
  mode: VisualPlanMode;
  reason?: string;
  prompt?: string;
  aspectRatio?: AspectRatio;
  platform?: string;
  /** Content style/lane that drove aspect-ratio selection. */
  lane?: string;
}

/**
 * Lane -> aspect ratio mapping. Twitter crops tall images aggressively, so
 * square is the safe default for feed cards; landscape suits link/thread
 * previews; portrait suits story-style degen drops. Falls back to square.
 */
const LANE_ASPECT_RATIO: Record<string, AspectRatio> = {
  // live ContentStyle values (content-generator.ts) - the vocabulary the engine actually
  // passes. alpha is a digest/link-preview style, so it matches the prompt's 16:9 intent.
  alpha: "landscape",
  community: "square",
  shitpost: "square",
  scam_alert: "square",
  gmbm: "square",
  gm: "square",
  degen_pulse: "portrait",
  degen: "portrait",
  prime_engagement: "square",
  prime: "square",
  thread: "landscape",
  announcement: "landscape",
};

/** How each aspect is described to the image model - must match mapFalImageSize(). */
const ASPECT_OUTPUT_SPEC: Record<AspectRatio, string> = {
  landscape: "16:9 landscape",
  square: "1:1 square",
  portrait: "9:16 portrait",
};

export function resolveLaneAspectRatio(lane?: string): AspectRatio {
  if (!lane) return "square";
  const key = lane.toLowerCase().replace(/[\s_-]+/g, "_");
  return LANE_ASPECT_RATIO[key] ?? "square";
}

const SECRET_LINE_PATTERNS = [
  /\b(private[_\s-]?key|api[_\s-]?key|secret|token|bearer|password)\b\s*[:=]\s*\S+/gi,
  /https?:\/\/\S+/gi,
];

export function sanitizeVisualPromptSeed(value: string): string {
  let sanitized = value;
  for (const pattern of SECRET_LINE_PATTERNS) {
    sanitized = sanitized.replace(pattern, "[redacted]");
  }

  return sanitized
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

export function buildVisualPrompt(input: VisualPostInput): string {
  const postSeed =
    sanitizeVisualPromptSeed(input.text) ||
    "Based AI builder shipping agent-native x402 rails on Base.";
  const style =
    sanitizeVisualPromptSeed(input.style ?? "builder alpha") || "builder alpha";
  const topic =
    sanitizeVisualPromptSeed(input.topic ?? "Base ecosystem") ||
    "Base ecosystem";

  const prompt = [
    "D0xedDev / DEVIO branded social image for a Base-native AI builder post.",
    `Post context: ${postSeed}`,
    `Topic: ${topic}. Style lane: ${style}.`,
    `Palette: Base blue ${BASE_BLUE}, electric blue ${ELECTRIC_BLUE}, deep navy/black, cyan glow.`,
    "Visual direction: premium cyberpunk HUD, clean high-contrast composition, tasteful grid/light trails, no clutter.",
    "Brand locks: include subtle D0xedDev and DEVIO identity cues; no impersonation, no logos other than abstract Base-blue geometry unless provided by the operator.",
    "Safety text: no financial advice, no guaranteed profits, no private data, no API keys, no wallet seed phrases.",
    `Output: ${ASPECT_OUTPUT_SPEC[resolveLaneAspectRatio(input.style)]} social card, readable on mobile, strong hook space, no tiny text.`,
  ].join(" ");

  return prompt.slice(0, 900);
}

export function planVisualAttachment(
  input: VisualPostInput,
): VisualAttachmentPlan {
  const prompt = buildVisualPrompt(input);

  if (!input.visualEngineEnabled) {
    return {
      shouldGenerate: false,
      mode: "disabled",
      reason: "VISUAL_ENGINE_ENABLED is not true.",
    };
  }

  if (!input.falApiKeyConfigured) {
    return {
      shouldGenerate: false,
      mode: "dry-run",
      reason: "FAL_AI_API_KEY is not configured; returning prompt only.",
      prompt,
      aspectRatio: resolveLaneAspectRatio(input.style),
      lane: input.style,
      platform: input.platform ?? "twitter",
    };
  }

  if (input.socialDryRun) {
    return {
      shouldGenerate: false,
      mode: "dry-run",
      reason:
        "SOCIAL_DRY_RUN is true; dry-run visual generation is planned but not executed.",
      prompt,
      aspectRatio: resolveLaneAspectRatio(input.style),
      lane: input.style,
      platform: input.platform ?? "twitter",
    };
  }

  return {
    shouldGenerate: true,
    mode: "generate",
    prompt,
    aspectRatio: resolveLaneAspectRatio(input.style),
    lane: input.style,
    platform: input.platform ?? "twitter",
  };
}

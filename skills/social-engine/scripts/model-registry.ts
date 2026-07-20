/**
 * Selectable LLM model registry for the social bots.
 *
 * Backs the `/model` slash command (@D0xDevbot): a curated menu of models the
 * LLM router (lib/llm-router) can serve — the full Claude lineup plus one entry
 * per other provider. Each entry's `id` is passed straight through to the router
 * as the `model` option, so the ids here must match what the router accepts.
 *
 * Primary brain is Nous Portal (Hermes 4 family) — Hermes-4-70B for social,
 * Hermes-4-405B for alpha analysis. See lib/llm-router.ts for the profile chain.
 */

export type ModelProvider =
  | "nous"
  | "anthropic"
  | "openrouter"
  | "groq"
  | "xai"
  | "ollama";

export interface SelectableModel {
  /** Exact model id handed to the LLM router as `opts.model`. */
  id: string;
  provider: ModelProvider;
  /** Human-readable label for the `/model` menu. */
  label: string;
  /** Env var that must be set for this provider ("" = local, always available). */
  apiKeyEnv: string;
  /** Short aliases accepted by `/model <alias>` (lowercase). */
  aliases: string[];
}

/**
 * The selectable menu. Order is intentional — the cost-first primary brains
 * (GLM-5.2 via Ollama Cloud, then Nous Hermes-4) lead, followed by the full
 * Claude lineup and the remaining router providers. Model ids mirror the
 * per-provider defaults in lib/llm-router.ts.
 */
export const SELECTABLE_MODELS: readonly SelectableModel[] = [
  {
    // Primary brain — runs on Ollama Cloud (no local RAM). Auth is daemon-side
    // (`ollama signin`), so there is no env key for the registry to check.
    id: "glm-5.2:cloud",
    provider: "ollama",
    label: "GLM-5.2 (Ollama Cloud)",
    apiKeyEnv: "",
    aliases: ["glm", "glm-5.2", "cloud"],
  },
  {
    id: "Hermes-4-405B",
    provider: "nous",
    label: "Hermes-4 405B (Nous)",
    apiKeyEnv: "NOUS_API_KEY",
    aliases: ["hermes", "nous", "hermes-4", "hermes4", "hermes-405b"],
  },
  {
    // Lightweight Hermes tier — used for high-volume social posts/replies.
    id: "Hermes-4-70B",
    provider: "nous",
    label: "Hermes-4 70B (Nous, social)",
    apiKeyEnv: "NOUS_API_KEY",
    aliases: ["hermes-70b", "hermes-social", "nous-70b"],
  },
  {
    id: "claude-haiku-4-5",
    provider: "anthropic",
    label: "Claude Haiku 4.5",
    apiKeyEnv: "ANTHROPIC_API_KEY",
    aliases: ["haiku", "claude-haiku", "claude"],
  },
  {
    id: "claude-sonnet-4-6",
    provider: "anthropic",
    label: "Claude Sonnet 4.6",
    apiKeyEnv: "ANTHROPIC_API_KEY",
    aliases: ["sonnet", "claude-sonnet"],
  },
  {
    id: "claude-opus-4-8",
    provider: "anthropic",
    label: "Claude Opus 4.8",
    apiKeyEnv: "ANTHROPIC_API_KEY",
    aliases: ["opus", "claude-opus"],
  },
  {
    id: "deepseek/deepseek-chat",
    provider: "openrouter",
    label: "DeepSeek Chat (OpenRouter)",
    apiKeyEnv: "OPENROUTER_API_KEY",
    aliases: ["deepseek", "openrouter"],
  },
  {
    id: "llama-3.3-70b-versatile",
    provider: "groq",
    label: "Llama 3.3 70B (Groq)",
    apiKeyEnv: "GROQ_API_KEY",
    aliases: ["llama", "groq"],
  },
  {
    id: "grok-2-latest",
    provider: "xai",
    label: "Grok 2 (xAI)",
    apiKeyEnv: "XAI_API_KEY",
    aliases: ["grok", "xai"],
  },
  {
    id: "qwen2.5:7b",
    provider: "ollama",
    label: "Qwen 2.5 7B (Ollama, local)",
    apiKeyEnv: "",
    aliases: ["qwen", "ollama", "local"],
  },
];

/** True when the provider for `model` has its API key set (local providers are always ready). */
export function isModelConfigured(
  model: SelectableModel,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (!model.apiKeyEnv) return true; // local provider (Ollama)
  return Boolean(env[model.apiKeyEnv]);
}

/** Resolve a model id or alias (case-insensitive) to a registry entry. */
export function findSelectableModel(query: string): SelectableModel | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  return SELECTABLE_MODELS.find(
    (m) => m.id.toLowerCase() === q || m.aliases.includes(q),
  );
}

/** True when `id` exactly matches a selectable model id. */
export function isSelectableModelId(id: string): boolean {
  const q = id.trim().toLowerCase();
  return SELECTABLE_MODELS.some((m) => m.id.toLowerCase() === q);
}

/**
 * Render the `/model` menu, marking the active model and each provider's
 * readiness (whether its API key is present in this runtime).
 */
export function formatModelMenu(
  activeId: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const active = findSelectableModel(activeId);
  const activeLabel = active ? `${active.label} (${active.id})` : activeId;

  const lines = SELECTABLE_MODELS.map((m) => {
    const isActive = m.id.toLowerCase() === activeId.trim().toLowerCase();
    const readiness = isModelConfigured(m, env) ? "ready" : "no key";
    return `${isActive ? "✅" : "▫️"} ${m.id} — ${m.label} [${readiness}]`;
  });

  return [
    `🤖 NUKEM model menu — active: ${activeLabel}`,
    "",
    "Switch with /model <name> (e.g. /model haiku):",
    ...lines,
  ].join("\n");
}

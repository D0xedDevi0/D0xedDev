/**
 * Devio chat health — pure, non-secret status model.
 *
 * Reports whether the chat is enabled and whether a usable LLM provider is
 * actually configured in THIS runtime, so an operator can confirm the deploy is
 * wired without guessing. It only ever emits booleans / counts / config — never
 * a key value — so it is safe to expose publicly.
 *
 * Kept pure (takes an env-like object) so it can be unit-tested.
 */
export interface ChatHealth {
  /** DEVIO_CHAT_ENABLED is not "false". */
  enabled: boolean;
  /**
   * Route-level readiness signal: enabled AND at least one *cloud* provider key
   * is configured (local Ollama doesn't count — it isn't reachable from a
   * serverless deploy).
   */
  ready: boolean;
  /** Which providers are configured/available in this runtime (no values revealed). */
  providersConfigured: {
    ollama: boolean;
    nous: boolean;
    groq: boolean;
    openrouter: boolean;
    anthropic: boolean;
    xai: boolean;
  };
  /** Number of OpenRouter keys configured (rotation pool size). */
  openRouterKeyCount: number;
  /** Effective provider fallback order. */
  providerOrder: string[];
  /** Per-IP requests/minute the route allows. */
  rateLimitPerMinute: number;
}

type Env = Record<string, string | undefined>;

const DEFAULT_PROVIDER_ORDER = [
  "ollama",
  "nous",
  "groq",
  "openrouter",
  "ollama_local",
  "anthropic",
  "xai",
];

/** Mirror of llm-router's OpenRouter key counting (kept pure / env-injected). */
function countOpenRouterKeys(env: Env): number {
  const multi = env.OPENROUTER_API_KEYS;
  if (multi) {
    return multi
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean).length;
  }
  return env.OPENROUTER_API_KEY ? 1 : 0;
}

export function buildChatHealth(env: Env): ChatHealth {
  const openRouterKeyCount = countOpenRouterKeys(env);
  const providersConfigured = {
    // Ollama is a local fallback target; treated as "available" but not a cloud
    // provider, so it never makes `ready` true on its own.
    ollama: true,
    nous: Boolean(env.NOUS_API_KEY),
    groq: Boolean(env.GROQ_API_KEY),
    openrouter: openRouterKeyCount > 0,
    anthropic: Boolean(env.ANTHROPIC_API_KEY),
    xai: Boolean(env.XAI_API_KEY),
  };

  const cloudReady =
    providersConfigured.nous ||
    providersConfigured.groq ||
    providersConfigured.openrouter ||
    providersConfigured.anthropic ||
    providersConfigured.xai;

  const enabled = (env.DEVIO_CHAT_ENABLED ?? "true").toLowerCase() !== "false";

  const providerOrder = (
    env.LLM_PROVIDER_ORDER || DEFAULT_PROVIDER_ORDER.join(",")
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const rawLimit = Number(env.DEVIO_CHAT_RATE_LIMIT);
  const rateLimitPerMinute =
    Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : 10;

  return {
    enabled,
    ready: enabled && cloudReady,
    providersConfigured,
    openRouterKeyCount,
    providerOrder,
    rateLimitPerMinute,
  };
}

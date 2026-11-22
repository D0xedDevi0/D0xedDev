export type LlmMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type LlmResponse = {
  provider: string;
  model?: string;
  text: string;
  raw?: unknown;
};

/** Task profile that selects a provider order tuned for the job. */
export type LlmProfile = "default" | "social" | "alpha";

export type LlmCallOptions = {
  /** optional hint, used by some providers */
  model?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  traceId?: string;
  /**
   * Task profile → picks a provider order tuned for the job:
   *  - "social": free/fast, non-"thinking" models first (short posts/replies)
   *  - "alpha": GLM-5.2 deep-reasoning first (heavy analysis)
   *  - "default" (omitted): the global LLM_PROVIDER_ORDER chain
   */
  profile?: LlmProfile;
};

// ─── Ultimate LLM Stack (Perfect Nous configuration) ────────────────────────
// Primary brain: Nous Portal (Hermes 4 family). Two-tier model split:
//   - social profile  → Hermes-4-70B (fast + cheap, plenty for 280-char posts)
//   - alpha  profile  → Hermes-4-405B (frontier reasoning for heavy analysis)
// Fallback chain (cost-first, premium demoted):
//   nous(Hermes-4) → groq(free) → ollama_local($0 net) → openrouter(cheap) →
//   ollama(cloud) → anthropic(demoted) → xai(demoted)
// Re-tune via LLM_PROVIDER_ORDER / LLM_PROVIDER_ORDER_SOCIAL / _ALPHA.
type ProviderName =
  | "ollama"
  | "nous"
  | "groq"
  | "openrouter"
  | "ollama_local"
  | "anthropic"
  | "xai";

type ProviderConfig = {
  name: ProviderName;
  enabled: boolean;
};

// ─── Budget tracking (wired into callLlmWithFallback) ────────────────────────
let _totalCostUsd = 0;

/** Returns cumulative LLM spend tracked this process lifetime. */
export function getLlmCostUsd(): number {
  return _totalCostUsd;
}

// ─── Cost constants (USD per token) ──────────────────────────────────────────
// OpenRouter DeepSeek: ~$0.14 / 1M tokens (both input and output)
const OPENROUTER_COST_PER_TOKEN = 0.00000014;
// XAI Grok-2: ~$5 / 1M input tokens
const XAI_INPUT_COST_PER_TOKEN = 0.000005;
// XAI Grok-2: ~$15 / 1M output tokens
const XAI_OUTPUT_COST_PER_TOKEN = 0.000015;
// Anthropic Claude Opus 4.8: $5 / 1M input tokens
const ANTHROPIC_INPUT_COST_PER_TOKEN = 0.000005;
// Anthropic Claude Opus 4.8: $25 / 1M output tokens
const ANTHROPIC_OUTPUT_COST_PER_TOKEN = 0.000025;

// ─── Cost knobs for the new primary providers ────────────────────────────────
// These default to 0 (untracked) until you set them to the provider's real
// published rates, so the LLM_BUDGET_LIMIT_USD guard can account for spend.
//
// Ollama Cloud models (e.g. glm-5.2:cloud) are PAID — set OLLAMA_COST_PER_TOKEN.
// Locally-hosted models (ollama_local) are free and never tracked.
function ollamaCloudCostPerToken(): number {
  return Number(process.env.OLLAMA_COST_PER_TOKEN) || 0;
}
// Nous Hermes-4 inference API — set per the Nous portal pricing.
function nousInputCostPerToken(): number {
  return Number(process.env.NOUS_INPUT_COST_PER_TOKEN) || 0;
}
function nousOutputCostPerToken(): number {
  return Number(process.env.NOUS_OUTPUT_COST_PER_TOKEN) || 0;
}

// ─── OpenRouter API key rotation ────────────────────────────────────────────
let _openrouterKeyIndex = 0;

function getOpenRouterKey(): string {
  const keys = process.env.OPENROUTER_API_KEYS;
  if (keys) {
    const keyList = keys
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);
    if (keyList.length > 0) {
      const key = keyList[_openrouterKeyIndex % keyList.length];
      _openrouterKeyIndex = (_openrouterKeyIndex + 1) % keyList.length;
      return key;
    }
  }
  const single = process.env.OPENROUTER_API_KEY;
  if (!single)
    throw new Error("OPENROUTER_API_KEY or OPENROUTER_API_KEYS missing");
  return single;
}

/** Returns the number of configured OpenRouter API keys (for monitoring). */
export function getOpenRouterKeyCount(): number {
  const keys = process.env.OPENROUTER_API_KEYS;
  if (keys) {
    return keys
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean).length;
  }
  return process.env.OPENROUTER_API_KEY ? 1 : 0;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Default timeout — configurable via LLM_TIMEOUT_MS env var. */
function defaultTimeoutMs(): number {
  return Number(process.env.LLM_TIMEOUT_MS) || 30_000;
}

/** Parse LLM_BUDGET_LIMIT_USD, treating absent/invalid as Infinity and 0 as 0. */
function parseBudgetLimit(): number {
  const raw = process.env.LLM_BUDGET_LIMIT_USD;
  if (raw == null || raw.trim() === "") return Infinity;
  const n = Number(raw);
  return Number.isNaN(n) ? Infinity : n;
}

type RetryableError = {
  status?: number;
  response?: { status?: number };
  code?: string;
  name?: string;
};

type ProviderJson = {
  message?: { content?: string };
  choices?: Array<{ message?: { content?: string } }>;
  content?: Array<{ text?: string }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    input_tokens?: number;
    output_tokens?: number;
  };
  _nonJson?: string;
};

class LlmHttpError extends Error {
  status?: number;
  body?: ProviderJson | null;
}

function asRetryableError(err: unknown): RetryableError {
  return err instanceof Error ? (err as RetryableError) : {};
}

function isRetryable(err: unknown) {
  const e = asRetryableError(err);
  const status = e.status ?? e.response?.status;
  return (
    status === 429 ||
    (typeof status === "number" && status >= 500 && status <= 599) ||
    e.code === "ETIMEDOUT" ||
    e.name === "AbortError" ||
    e.name === "TimeoutError" ||
    e.code === "ABORT_ERR"
  );
}

async function fetchJson(url: string, init: RequestInit, timeoutMs?: number) {
  const timeout = timeoutMs ?? defaultTimeoutMs();
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeout);
  try {
    const res = await fetch(url, { ...init, signal: ac.signal });
    const text = await res.text();
    let json: ProviderJson | null;
    try {
      json = text ? (JSON.parse(text) as ProviderJson) : null;
    } catch {
      json = { _nonJson: text };
    }
    if (!res.ok) {
      const e = new LlmHttpError(`HTTP ${res.status} from ${url}`);
      e.status = res.status;
      e.body = json;
      throw e;
    }
    return json;
  } finally {
    clearTimeout(t);
  }
}

/**
 * Validate that the LLM response text is non-empty.
 * Throws if the provider returned a blank/null response so we can fall through.
 */
function validateResponseText(text: string, provider: string): void {
  if (!text || text.trim().length === 0) {
    const e = new LlmHttpError(`Empty response from ${provider}`);
    e.status = 502;
    throw e;
  }
}

// ─── Ollama (native /api/chat transport — local daemon) ──────────────────────
// The local-net provider (and the cloud-primary when no OLLAMA_API_KEY is set)
// speak Ollama's native /api/chat API. A signed-in local daemon can proxy
// `:cloud` models through this same path.
async function ollamaChat(
  messages: LlmMessage[],
  opts: LlmCallOptions,
  model: string,
  baseUrl: string,
): Promise<ProviderJson | null> {
  return fetchJson(
    `${baseUrl}/api/chat`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        options: {
          temperature: opts.temperature ?? 0.7,
          num_predict: opts.maxTokens,
        },
        stream: false,
      }),
    },
    opts.timeoutMs,
  );
}

/**
 * Decide how the primary Ollama provider reaches its model.
 *
 * With OLLAMA_API_KEY set we hit Ollama Cloud's OpenAI-compatible endpoint
 * directly (Bearer auth — no local daemon / `ollama signin` needed). This is the
 * robust path for cloud models like glm-5.2:cloud and also works on serverless.
 * Without a key we use a local daemon's native /api/chat (a signed-in daemon can
 * still proxy `:cloud` models there).
 */
export function resolveOllamaCloudConfig(
  env: NodeJS.ProcessEnv = process.env,
): { useCloud: boolean; baseUrl: string } {
  const apiKey = env.OLLAMA_API_KEY?.trim();
  if (apiKey) {
    return {
      useCloud: true,
      baseUrl: env.OLLAMA_CLOUD_BASE_URL || "https://ollama.com/v1",
    };
  }
  return {
    useCloud: false,
    baseUrl: env.OLLAMA_BASE_URL || "http://localhost:11434",
  };
}

// ─── Ollama (Tier 0 — primary brain; default GLM-5.2 via Ollama Cloud) ────────
// `:cloud` models run on Ollama's infra (no local RAM) and are PAID — see
// OLLAMA_COST_PER_TOKEN for budget tracking. When OLLAMA_API_KEY is set this
// calls the OpenAI-compatible cloud endpoint directly; otherwise it falls
// through to a local daemon. Falls through to the next provider on any failure.
async function callOllama(
  messages: LlmMessage[],
  opts: LlmCallOptions,
): Promise<LlmResponse> {
  const model = opts.model || process.env.OLLAMA_MODEL || "glm-5.2:cloud";
  const { useCloud, baseUrl } = resolveOllamaCloudConfig();

  let json: ProviderJson | null;
  let text: string;

  if (useCloud) {
    // Ollama Cloud — OpenAI-compatible (/v1/chat/completions), Bearer auth.
    json = await fetchJson(
      `${baseUrl}/chat/completions`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.OLLAMA_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: opts.temperature ?? 0.7,
          max_tokens: opts.maxTokens,
        }),
      },
      opts.timeoutMs,
    );
    text = json?.choices?.[0]?.message?.content ?? "";
  } else {
    // Local daemon (signed in via `ollama signin`) — native /api/chat, no auth.
    json = await ollamaChat(messages, opts, model, baseUrl);
    text = json?.message?.content ?? "";
  }

  validateResponseText(text, "ollama");

  // Cloud models are paid; track spend only when a rate is configured.
  const costPerToken = ollamaCloudCostPerToken();
  if (costPerToken > 0) {
    const inputTokens = json?.usage?.prompt_tokens ?? 0;
    const outputTokens = json?.usage?.completion_tokens ?? 0;
    _totalCostUsd += (inputTokens + outputTokens) * costPerToken;
    const budgetCap = parseBudgetLimit();
    if (_totalCostUsd >= budgetCap) {
      console.warn(
        `[llm-router] Budget limit reached after Ollama (cloud) call: $${_totalCostUsd.toFixed(4)} / $${budgetCap.toFixed(2)}`,
      );
    }
  }

  return { provider: "ollama", model, text, raw: json };
}

// ─── Ollama Local (genuinely free $0 net) ────────────────────────────────────
// A small locally-hosted model (e.g. qwen2.5:7b on a 16GB box). Always free, so
// never tracked against the budget. Covers provider outages / rate-limits — not
// budget exhaustion (the budget guard is a deliberate hard stop).
async function callOllamaLocal(
  messages: LlmMessage[],
  opts: LlmCallOptions,
): Promise<LlmResponse> {
  const model = opts.model || process.env.OLLAMA_LOCAL_MODEL || "qwen2.5:7b";
  const baseUrl =
    process.env.OLLAMA_LOCAL_BASE_URL ||
    process.env.OLLAMA_BASE_URL ||
    "http://localhost:11434";

  const json = await ollamaChat(messages, opts, model, baseUrl);
  const text = json?.message?.content ?? "";
  validateResponseText(text, "ollama_local");
  return { provider: "ollama_local", model, text, raw: json };
}

// ─── Groq (Tier 1 — Free Cloud, Rate-Limited) ──────────────────────────────
async function callGroq(
  messages: LlmMessage[],
  opts: LlmCallOptions,
): Promise<LlmResponse> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error("GROQ_API_KEY missing");

  const model =
    opts.model || process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

  const json = await fetchJson(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: opts.temperature ?? 0.7,
        max_tokens: opts.maxTokens,
      }),
    },
    opts.timeoutMs,
  );

  const text = json?.choices?.[0]?.message?.content ?? "";
  validateResponseText(text, "groq");
  return { provider: "groq", model, text, raw: json };
}

// ─── OpenRouter (Tier 2 — Cheap Cloud, $0.14/M) ────────────────────────────
async function callOpenRouter(
  messages: LlmMessage[],
  opts: LlmCallOptions,
): Promise<LlmResponse> {
  const key = getOpenRouterKey();

  const model =
    opts.model || process.env.OPENROUTER_MODEL || "deepseek/deepseek-chat";

  const json = await fetchJson(
    "https://openrouter.ai/api/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        // Optional but recommended by OpenRouter
        "HTTP-Referer":
          process.env.OPENROUTER_REFERER || "https://d0xeddev.com",
        "X-Title": process.env.OPENROUTER_APP_NAME || "d0xeddev",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: opts.temperature ?? 0.7,
        max_tokens: opts.maxTokens,
      }),
    },
    opts.timeoutMs,
  );

  const text = json?.choices?.[0]?.message?.content ?? "";
  validateResponseText(text, "openrouter");

  // Track approximate cost for OpenRouter (DeepSeek: ~$0.14/M tokens)
  const inputTokens = json?.usage?.prompt_tokens ?? 0;
  const outputTokens = json?.usage?.completion_tokens ?? 0;
  _totalCostUsd += (inputTokens + outputTokens) * OPENROUTER_COST_PER_TOKEN;

  // Post-increment budget check (guards against concurrent overshoot)
  const budgetCap = parseBudgetLimit();
  if (_totalCostUsd >= budgetCap) {
    console.warn(
      `[llm-router] Budget limit reached after OpenRouter call: $${_totalCostUsd.toFixed(4)} / $${budgetCap.toFixed(2)}`,
    );
  }

  return { provider: "openrouter", model, text, raw: json };
}

// ─── XAI / Grok (Tier 3 — Premium, Emergency Only) ─────────────────────────
async function callXai(
  messages: LlmMessage[],
  opts: LlmCallOptions,
): Promise<LlmResponse> {
  const key = process.env.XAI_API_KEY;
  if (!key) throw new Error("XAI_API_KEY missing");

  const model = opts.model || process.env.XAI_MODEL || "grok-2-latest";

  const json = await fetchJson(
    "https://api.x.ai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: opts.temperature ?? 0.7,
        max_tokens: opts.maxTokens,
      }),
    },
    opts.timeoutMs,
  );

  const text = json?.choices?.[0]?.message?.content ?? "";
  validateResponseText(text, "xai");

  // Track approximate cost for XAI (Grok: ~$5/M input, $15/M output)
  const inputTokens = json?.usage?.prompt_tokens ?? 0;
  const outputTokens = json?.usage?.completion_tokens ?? 0;
  _totalCostUsd +=
    inputTokens * XAI_INPUT_COST_PER_TOKEN +
    outputTokens * XAI_OUTPUT_COST_PER_TOKEN;

  // Post-increment budget check (guards against concurrent overshoot)
  const budgetCap = parseBudgetLimit();
  if (_totalCostUsd >= budgetCap) {
    console.warn(
      `[llm-router] Budget limit reached after XAI call: $${_totalCostUsd.toFixed(4)} / $${budgetCap.toFixed(2)}`,
    );
  }

  return { provider: "xai", model, text, raw: json };
}

// ─── Anthropic / Claude (Tier 3 — Premium quality) ─────────────────────────
async function callAnthropic(
  messages: LlmMessage[],
  opts: LlmCallOptions,
): Promise<LlmResponse> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("ANTHROPIC_API_KEY missing");

  const model = opts.model || process.env.ANTHROPIC_MODEL || "claude-opus-4-8";

  // Anthropic's Messages API takes the system prompt as a top-level field,
  // separate from the user/assistant turns.
  const systemPrompt = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const turns = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({ role: m.role, content: m.content }));

  const json = await fetchJson(
    "https://api.anthropic.com/v1/messages",
    {
      method: "POST",
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      // NB: temperature is intentionally omitted — Opus 4.8 / 4.7 reject
      // sampling params with a 400. Steer via prompting instead.
      body: JSON.stringify({
        model,
        max_tokens: opts.maxTokens ?? 1024,
        ...(systemPrompt ? { system: systemPrompt } : {}),
        messages: turns,
      }),
    },
    opts.timeoutMs,
  );

  const text = json?.content?.[0]?.text ?? "";
  validateResponseText(text, "anthropic");

  // Track approximate cost for Anthropic (Opus 4.8: $5/M input, $25/M output)
  const inputTokens = json?.usage?.input_tokens ?? 0;
  const outputTokens = json?.usage?.output_tokens ?? 0;
  _totalCostUsd +=
    inputTokens * ANTHROPIC_INPUT_COST_PER_TOKEN +
    outputTokens * ANTHROPIC_OUTPUT_COST_PER_TOKEN;

  // Post-increment budget check (guards against concurrent overshoot)
  const budgetCap = parseBudgetLimit();
  if (_totalCostUsd >= budgetCap) {
    console.warn(
      `[llm-router] Budget limit reached after Anthropic call: $${_totalCostUsd.toFixed(4)} / $${budgetCap.toFixed(2)}`,
    );
  }

  return { provider: "anthropic", model, text, raw: json };
}

// ─── Nous / Hermes (Nous Research inference API — OpenAI-compatible) ──────────
async function callNous(
  messages: LlmMessage[],
  opts: LlmCallOptions,
): Promise<LlmResponse> {
  const key = process.env.NOUS_API_KEY;
  if (!key) throw new Error("NOUS_API_KEY missing");

  const baseUrl =
    process.env.NOUS_BASE_URL || "https://inference-api.nousresearch.com/v1";
  // Two-tier Hermes model: 70B for high-volume social copy, 405B for heavy
  // alpha analysis. Explicit NOUS_MODEL_SOCIAL / NOUS_MODEL_ALPHA env wins per
  // profile; NOUS_MODEL (if set) still wins for global overrides.
  const profileModel =
    opts.profile === "social"
      ? process.env.NOUS_MODEL_SOCIAL
      : opts.profile === "alpha"
        ? process.env.NOUS_MODEL_ALPHA
        : undefined;
  const defaultModel =
    opts.profile === "social"
      ? NOUS_MODEL_SOCIAL_DEFAULT
      : opts.profile === "alpha"
        ? NOUS_MODEL_ALPHA_DEFAULT
        : "Hermes-4-405B";
  const model =
    opts.model || process.env.NOUS_MODEL || profileModel || defaultModel;

  const json = await fetchJson(
    `${baseUrl}/chat/completions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: opts.temperature ?? 0.7,
        max_tokens: opts.maxTokens,
      }),
    },
    opts.timeoutMs,
  );

  const text = json?.choices?.[0]?.message?.content ?? "";
  validateResponseText(text, "nous");

  // Track spend only when per-token rates are configured (Nous portal pricing).
  const inCost = nousInputCostPerToken();
  const outCost = nousOutputCostPerToken();
  if (inCost > 0 || outCost > 0) {
    const inputTokens = json?.usage?.prompt_tokens ?? 0;
    const outputTokens = json?.usage?.completion_tokens ?? 0;
    _totalCostUsd += inputTokens * inCost + outputTokens * outCost;
    const budgetCap = parseBudgetLimit();
    if (_totalCostUsd >= budgetCap) {
      console.warn(
        `[llm-router] Budget limit reached after Nous call: $${_totalCostUsd.toFixed(4)} / $${budgetCap.toFixed(2)}`,
      );
    }
  }

  return { provider: "nous", model, text, raw: json };
}

// ─── Provider dispatch map ──────────────────────────────────────────────────
const PROVIDER_DISPATCH: Record<
  ProviderName,
  (messages: LlmMessage[], opts: LlmCallOptions) => Promise<LlmResponse>
> = {
  ollama: callOllama,
  nous: callNous,
  groq: callGroq,
  openrouter: callOpenRouter,
  ollama_local: callOllamaLocal,
  anthropic: callAnthropic,
  xai: callXai,
};

// ─── Task-aware provider ordering ────────────────────────────────────────────
// Perfect Nous stack: Nous Portal (Hermes 4 family) is the primary brain for
// every task profile, since "Hermes" == Nous Research models. The free cloud
// tiers (Groq, local Ollama) stay in the chain purely as a resilience net if
// the Nous key is rate-limited or down. The premium paid providers (Anthropic
// Opus, xAI Grok) are demoted to the tail so we never pay premium rates unless
// everything else fails. (Profile env overrides still win, so this stays
// tunable per deployment.)
const DEFAULT_CHAIN = "nous,groq,ollama_local,openrouter,ollama,anthropic,xai";
// Social posts/replies are short — lead with Nous (Hermes-4-70B via
// NOUS_MODEL_SOCIAL), fall back to free Groq / local Ollama only if Nous is
// unavailable. Premium providers stay demoted.
const SOCIAL_CHAIN = "nous,groq,ollama_local,openrouter,ollama,anthropic,xai";
// Alpha analysis benefits from Hermes-4-405B (NOUS_MODEL_ALPHA) — lead with
// Nous, free tiers behind it, premium demoted.
const ALPHA_CHAIN = "nous,groq,ollama_local,openrouter,ollama,anthropic,xai";

// Two-tier Hermes model choice: lightweight 70B for high-volume social copy,
// frontier 405B for heavy analysis. Override via NOUS_MODEL_* env vars.
const NOUS_MODEL_SOCIAL_DEFAULT = "Hermes-4-70B";
const NOUS_MODEL_ALPHA_DEFAULT = "Hermes-4-405B";

/**
 * Resolve the provider fallback order for a task profile. Each profile is
 * overridable by its own env var; "default" preserves the historic
 * LLM_PROVIDER_ORDER behavior so existing callers are unchanged.
 */
export function resolveProviderOrder(
  profile: LlmProfile = "default",
  env: NodeJS.ProcessEnv = process.env,
): ProviderName[] {
  let raw: string;
  if (profile === "social") {
    raw = env.LLM_PROVIDER_ORDER_SOCIAL || SOCIAL_CHAIN;
  } else if (profile === "alpha") {
    raw = env.LLM_PROVIDER_ORDER_ALPHA || ALPHA_CHAIN;
  } else {
    raw = env.LLM_PROVIDER_ORDER || DEFAULT_CHAIN;
  }
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean) as ProviderName[];
}

/**
 * Call LLM with the full fallback chain.
 *
 * Order is Nous-first for every task profile (Nous Portal is the primary
 *   brain): nous → groq → ollama_local → openrouter → ollama, with the premium
 *   paid providers (anthropic, xai) demoted to the tail.
 * Override via LLM_PROVIDER_ORDER env var (comma-separated), or per profile via
 * LLM_PROVIDER_ORDER_SOCIAL / LLM_PROVIDER_ORDER_ALPHA; opts.profile selects
 * which per-profile override applies.
 *
 * Includes:
 *  - Per-provider retry with exponential backoff
 *  - Budget enforcement via LLM_BUDGET_LIMIT_USD
 *  - Response validation (rejects empty responses)
 *  - Configurable timeout via LLM_TIMEOUT_MS
 */
export async function callLlmWithFallback(
  messages: LlmMessage[],
  opts: LlmCallOptions = {},
): Promise<LlmResponse> {
  // Budget guard — uses parseBudgetLimit() so budget=0 means "block all paid calls"
  const effectiveBudget = parseBudgetLimit();
  if (_totalCostUsd >= effectiveBudget) {
    throw new Error(
      `LLM budget limit reached: $${_totalCostUsd.toFixed(4)} / $${effectiveBudget.toFixed(2)}`,
    );
  }

  const order = resolveProviderOrder(opts.profile);

  const providers: ProviderConfig[] = order.map((name) => ({
    name,
    enabled: true,
  }));

  let lastErr: unknown;

  for (const p of providers) {
    if (!p.enabled) continue;

    const callFn = PROVIDER_DISPATCH[p.name];
    if (!callFn) {
      console.warn(`[llm-router] Unknown provider: ${p.name}, skipping`);
      continue;
    }

    // small retry loop per provider — clamp to min 1 and guard NaN
    const rawAttempts = Number(process.env.LLM_MAX_ATTEMPTS_PER_PROVIDER ?? 2);
    const maxAttempts = Number.isNaN(rawAttempts)
      ? 2
      : Math.max(1, Math.floor(rawAttempts));
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await callFn(messages, opts);
      } catch (err: unknown) {
        lastErr = err;
        const retry = isRetryable(err) && attempt < maxAttempts;
        if (!retry) break;
        const backoffMs =
          250 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 200);
        await sleep(backoffMs);
      }
    }
  }

  throw lastErr || new Error("All LLM providers failed");
}

// ─── Multi-Provider LLMRouter class ──────────────────────────────────────────

export interface LLMConfig {
  provider: "openai" | "anthropic" | "groq" | "local";
  model: string;
  apiKey: string;
  baseUrl?: string;
  maxTokens?: number;
  temperature?: number;
  costPerInputToken?: number;
  costPerOutputToken?: number;
}

export interface LLMRequest {
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  config?: Partial<LLMConfig>;
  jsonMode?: boolean;
  maxRetries?: number;
}

export interface LLMRouterResponse {
  content: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
  cached: boolean;
}

interface CostSummary {
  totalCostUsd: number;
  requestCount: number;
  cacheHitRate: number;
}

function hashMessages(messages: LLMRequest["messages"]): string {
  return JSON.stringify(messages);
}

function estimateTokens(text: string): number {
  // ~4 characters per token (rough estimate)
  return Math.ceil(text.length / 4);
}

export class LLMRouter {
  private providers: LLMConfig[];
  private cache: Map<string, LLMRouterResponse>;
  private totalCostUsd: number;
  private budgetLimitUsd: number;
  private requestCount: number;
  private cacheHits: number;

  constructor(providers: LLMConfig[], budgetLimitUsd = Infinity) {
    this.providers = providers;
    this.cache = new Map();
    this.totalCostUsd = 0;
    this.budgetLimitUsd = budgetLimitUsd;
    this.requestCount = 0;
    this.cacheHits = 0;
  }

  async complete(request: LLMRequest): Promise<LLMRouterResponse> {
    const cacheKey = hashMessages(request.messages);

    // Return cached response if available
    const cached = this.cache.get(cacheKey);
    if (cached) {
      this.cacheHits++;
      return { ...cached, cached: true };
    }

    if (this.providers.length === 0) {
      throw new Error("No LLM providers configured");
    }

    return this.callProvider(this.providers[0], request, cacheKey);
  }

  async completeWithFallback(request: LLMRequest): Promise<LLMRouterResponse> {
    const cacheKey = hashMessages(request.messages);

    // Return cached response if available
    const cached = this.cache.get(cacheKey);
    if (cached) {
      this.cacheHits++;
      return { ...cached, cached: true };
    }

    let lastErr: unknown;
    const maxRetries = request.maxRetries ?? 2;

    for (const provider of this.providers) {
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          return await this.callProvider(provider, request, cacheKey);
        } catch (err: unknown) {
          lastErr = err;
          const retryable = isRetryable(err) && attempt < maxRetries;
          if (!retryable) break;
          const backoffMs =
            250 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 200);
          await sleep(backoffMs);
        }
      }
    }

    throw lastErr || new Error("All LLM providers failed");
  }

  private async callProvider(
    providerCfg: LLMConfig,
    request: LLMRequest,
    cacheKey: string,
  ): Promise<LLMRouterResponse> {
    // Budget guard
    if (this.totalCostUsd >= this.budgetLimitUsd) {
      throw new Error(
        `LLM budget limit reached: $${this.budgetLimitUsd.toFixed(4)}`,
      );
    }

    const merged: LLMConfig = { ...providerCfg, ...request.config };
    const startMs = Date.now();

    let json: ProviderJson | null;
    const baseUrl = merged.baseUrl;

    if (merged.provider === "openai" || merged.provider === "local") {
      const url = baseUrl || "https://api.openai.com/v1/chat/completions";
      json = await fetchJson(
        url,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${merged.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: merged.model,
            messages: request.messages,
            temperature: merged.temperature ?? 0.7,
            max_tokens: merged.maxTokens,
            ...(request.jsonMode
              ? { response_format: { type: "json_object" } }
              : {}),
          }),
        },
        30_000,
      );
    } else if (merged.provider === "anthropic") {
      const url = baseUrl || "https://api.anthropic.com/v1/messages";
      const systemMsg = request.messages.find((m) => m.role === "system");
      const otherMsgs = request.messages.filter((m) => m.role !== "system");
      json = await fetchJson(
        url,
        {
          method: "POST",
          headers: {
            "x-api-key": merged.apiKey,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: merged.model,
            max_tokens: merged.maxTokens ?? 1024,
            ...(systemMsg ? { system: systemMsg.content } : {}),
            messages: otherMsgs,
            temperature: merged.temperature ?? 0.7,
          }),
        },
        30_000,
      );
    } else if (merged.provider === "groq") {
      const url = baseUrl || "https://api.groq.com/openai/v1/chat/completions";
      json = await fetchJson(
        url,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${merged.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: merged.model,
            messages: request.messages,
            temperature: merged.temperature ?? 0.7,
            max_tokens: merged.maxTokens,
            ...(request.jsonMode
              ? { response_format: { type: "json_object" } }
              : {}),
          }),
        },
        30_000,
      );
    } else {
      throw new Error(`Unknown provider: ${(merged as LLMConfig).provider}`);
    }

    const latencyMs = Date.now() - startMs;

    // Extract content and token counts
    let content = "";
    let inputTokens = 0;
    let outputTokens = 0;

    if (merged.provider === "anthropic") {
      content = json?.content?.[0]?.text ?? "";
      inputTokens =
        json?.usage?.input_tokens ??
        estimateTokens(JSON.stringify(request.messages));
      outputTokens = json?.usage?.output_tokens ?? estimateTokens(content);
    } else {
      content = json?.choices?.[0]?.message?.content ?? "";
      inputTokens =
        json?.usage?.prompt_tokens ??
        estimateTokens(JSON.stringify(request.messages));
      outputTokens = json?.usage?.completion_tokens ?? estimateTokens(content);
    }

    // Cost calculation
    const costUsd =
      inputTokens * (merged.costPerInputToken ?? 0) +
      outputTokens * (merged.costPerOutputToken ?? 0);

    this.totalCostUsd += costUsd;
    this.requestCount++;

    const response: LLMRouterResponse = {
      content,
      provider: merged.provider,
      model: merged.model,
      inputTokens,
      outputTokens,
      costUsd,
      latencyMs,
      cached: false,
    };

    this.cache.set(cacheKey, response);
    return response;
  }

  getCostSummary(): CostSummary {
    const totalRequests = this.requestCount + this.cacheHits;
    return {
      totalCostUsd: this.totalCostUsd,
      requestCount: totalRequests,
      cacheHitRate: totalRequests > 0 ? this.cacheHits / totalRequests : 0,
    };
  }
}

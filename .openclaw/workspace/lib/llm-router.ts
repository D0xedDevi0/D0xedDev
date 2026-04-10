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

export type LlmCallOptions = {
  /** optional hint, used by some providers */
  model?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  traceId?: string;
};

type ProviderName = "openrouter" | "xai" | "ollama";

type ProviderConfig = {
  name: ProviderName;
  enabled: boolean;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function isRetryable(err: any) {
  const status = err?.status ?? err?.response?.status;
  return (
    status === 429 ||
    (status >= 500 && status <= 599) ||
    err?.code === "ETIMEDOUT"
  );
}

async function fetchJson(url: string, init: RequestInit, timeoutMs = 30_000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: ac.signal });
    const text = await res.text();
    let json: any;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { _nonJson: text };
    }
    if (!res.ok) {
      const e: any = new Error(`HTTP ${res.status} from ${url}`);
      e.status = res.status;
      e.body = json;
      throw e;
    }
    return json;
  } finally {
    clearTimeout(t);
  }
}

async function callOpenRouter(
  messages: LlmMessage[],
  opts: LlmCallOptions,
): Promise<LlmResponse> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error("OPENROUTER_API_KEY missing");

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
  return { provider: "openrouter", model, text, raw: json };
}

async function callXai(
  messages: LlmMessage[],
  opts: LlmCallOptions,
): Promise<LlmResponse> {
  const key = process.env.XAI_API_KEY;
  if (!key) throw new Error("XAI_API_KEY missing");

  const model = opts.model || process.env.XAI_MODEL || "grok-4.20-0309-reasoning";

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
  return { provider: "xai", model, text, raw: json };
}

async function callOllama(
  messages: LlmMessage[],
  opts: LlmCallOptions,
): Promise<LlmResponse> {
  const model = opts.model || process.env.OLLAMA_MODEL || "qwen2.5:7b";
  const baseUrl = process.env.OLLAMA_BASE_URL || "https://localhost:14343";

  // For older Ollama or custom setups, sometimes api/chat is used.
  // We use standard /api/chat.
  const json = await fetchJson(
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

  const text = json?.message?.content ?? "";
  return { provider: "ollama", model, text, raw: json };
}

export async function callLlmWithFallback(
  messages: LlmMessage[],
  opts: LlmCallOptions = {},
): Promise<LlmResponse> {
  const orderEnv = process.env.LLM_PROVIDER_ORDER;
  const order: ProviderName[] = (
    orderEnv ? orderEnv.split(",") : ["openrouter", "xai"]
  )
    .map((s) => s.trim())
    .filter(Boolean) as ProviderName[];

  const providers: ProviderConfig[] = order.map((name) => ({
    name,
    enabled: true,
  }));

  let lastErr: any;

  for (const p of providers) {
    if (!p.enabled) continue;

    // small retry loop per provider
    const maxAttempts = Number(process.env.LLM_MAX_ATTEMPTS_PER_PROVIDER || 2);
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        if (p.name === "openrouter")
          return await callOpenRouter(messages, opts);
        if (p.name === "xai") return await callXai(messages, opts);
        if (p.name === "ollama") return await callOllama(messages, opts);
        throw new Error(`Unknown provider: ${p.name}`);
      } catch (err: any) {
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

    let lastErr: any;
    const maxRetries = request.maxRetries ?? 2;

    for (const provider of this.providers) {
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          return await this.callProvider(provider, request, cacheKey);
        } catch (err: any) {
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

    let json: any;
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

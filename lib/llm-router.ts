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

type ProviderName = "openrouter" | "xai";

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
  return { provider: "xai", model, text, raw: json };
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

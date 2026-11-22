/**
 * Ask Devio chat — pure, framework-free helpers shared by the UI widget and
 * its tests. No React / DOM / network here, so the message-shaping logic can
 * be unit-tested in isolation and kept in lockstep with the server-side guard
 * (app/api/devio-chat/chat-guard.ts).
 *
 * NOTE: this file is type-checked under the app's ES5 target, so it sticks to
 * array operations only (no Map/Set iteration / downlevel-iteration).
 */
import { DEVIO_CHAT_LIMITS } from "../api/devio-chat/chat-limits";

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
  /** Mesh-grounded memory proof cards attached to assistant replies. */
  proofCards?: MeshProofCard[];
}

/**
 * Client-side view of the shared chat limits. Values are derived from the
 * single source of truth (app/api/devio-chat/chat-limits.ts) so the client and
 * server input bounds can never drift.
 */
export const ASK_DEVIO_LIMITS = {
  /** Max characters accepted from a single user message (matches server). */
  maxInputChars: DEVIO_CHAT_LIMITS.maxCharsPerMessage,
  /** Max messages kept in the rolling history sent to the API. */
  maxMessages: DEVIO_CHAT_LIMITS.maxMessages,
} as const;

/** Trim + clamp a raw textarea value into a safe message body. */
export function sanitizeChatInput(raw: string): string {
  return raw.trim().slice(0, ASK_DEVIO_LIMITS.maxInputChars);
}

/** True when the input has real content worth sending. */
export function isSendableInput(raw: string): boolean {
  return sanitizeChatInput(raw).length > 0;
}

/**
 * Append a message to history, returning a new bounded array. Empty content is
 * ignored; only the most recent `maxMessages` are kept so prompt size/cost stay
 * capped (matching the server guard).
 */
export function appendMessage(
  history: ChatMessage[],
  role: ChatRole,
  content: string,
  proofCards?: MeshProofCard[],
): ChatMessage[] {
  const trimmed = sanitizeChatInput(content);
  if (!trimmed) return history.slice(-ASK_DEVIO_LIMITS.maxMessages);
  // Carry the proofCards key only when there is something to carry. A key that
  // is always present but undefined makes otherwise-equal messages compare
  // unequal (deepStrictEqual, and any structural diff) for no benefit.
  const message: ChatMessage =
    proofCards && proofCards.length > 0
      ? { role, content: trimmed, proofCards }
      : { role, content: trimmed };
  return history.concat([message]).slice(-ASK_DEVIO_LIMITS.maxMessages);
}

/** Build the request body for `POST /api/devio-chat`. */
export function buildChatRequestBody(messages: ChatMessage[]): {
  messages: ChatMessage[];
} {
  return {
    messages: messages
      .map((m) => ({ ...m, content: sanitizeChatInput(m.content) }))
      .filter((m) => m.content.length > 0)
      .slice(-ASK_DEVIO_LIMITS.maxMessages),
  };
}

export interface ParsedChatReply {
  /** Assistant text to render (always non-empty). */
  text: string;
  /** True when the backend degraded (disabled / rate-limited / no model). */
  degraded: boolean;
  /** Mesh-grounded memory proof cards (v0.26.0 real-memory grounding). */
  proofCards?: MeshProofCard[];
}

export interface MeshProofCard {
  id: string;
  content: string;
  provenance: string;
  trust: number;
  by: string;
}

const FALLBACK_REPLY =
  "Devio glitched for a sec — try that again in a moment. 🟦";

/**
 * Normalize any `/api/devio-chat` response (success, degraded, or error) into a
 * single assistant message to display. `ok` is the fetch `Response.ok` flag, so
 * non-2xx bodies (`{ error }` from 400/429/503) still surface as a reply.
 */
export function parseChatReply(ok: boolean, payload: unknown): ParsedChatReply {
  const data = (payload ?? {}) as {
    text?: unknown;
    error?: unknown;
    degraded?: unknown;
    proofCards?: unknown;
  };
  const text = typeof data.text === "string" ? data.text.trim() : "";
  const error = typeof data.error === "string" ? data.error.trim() : "";
  const degraded = data.degraded === true || !ok;

  let proofCards: MeshProofCard[] | undefined;
  if (Array.isArray(data.proofCards)) {
    proofCards = data.proofCards.filter(
      (c): c is MeshProofCard =>
        typeof c === "object" && c !== null &&
        typeof (c as MeshProofCard).id === "string" &&
        typeof (c as MeshProofCard).content === "string",
    );
    if (proofCards.length === 0) proofCards = undefined;
  }

  if (text) return proofCards ? { text, degraded, proofCards } : { text, degraded };
  if (error) return { text: error, degraded: true };
  return { text: FALLBACK_REPLY, degraded: true };
}

// ─── /api/devio-agent helpers (Hermes-style agentic mode) ──────────────────────
// Same message-shaping as the chat endpoint, plus an `agent` flag so the server
// routes to runAgenticLoop (real Devio tools), and richer reply fields
// (toolCallsExecuted, reasoning) surfaced in the UI.

export interface DevioAgentReply extends ParsedChatReply {
  /** Number of Hermes tool calls executed in the agent run. */
  toolCallsExecuted?: number;
  /** Reasoning trace (only when the user enabled agent reasoning). */
  reasoning?: string;
}

/** Build the request body for `POST /api/devio-agent`. */
export function buildAgentRequestBody(
  messages: ChatMessage[],
  opts: { reasoning?: boolean } = {},
): { messages: ChatMessage[]; reasoning?: boolean } {
  const base = buildChatRequestBody(messages);
  return { ...base, reasoning: opts.reasoning === true };
}

/** Normalize an `/api/devio-agent` response into a richer assistant reply. */
export function parseAgentReply(ok: boolean, payload: unknown): DevioAgentReply {
  const base = parseChatReply(ok, payload);
  const data = (payload ?? {}) as {
    toolCallsExecuted?: unknown;
    reasoning?: unknown;
  };
  return {
    ...base,
    toolCallsExecuted:
      typeof data.toolCallsExecuted === "number" ? data.toolCallsExecuted : undefined,
    reasoning: typeof data.reasoning === "string" ? data.reasoning.trim() || undefined : undefined,
  };
}

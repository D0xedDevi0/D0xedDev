/**
 * Devio chat — single source of truth for input/usage limits.
 *
 * Imported by BOTH the server-side guard (chat-guard.ts / route.ts) and the
 * client widget (app/components/ask-devio-chat-lib.ts) so the client can never
 * advertise different bounds than the server enforces. Pure constants with no
 * I/O or server-only imports, so it is safe to include in the client bundle.
 */
export const DEVIO_CHAT_LIMITS = {
  /** Max messages (user+assistant) accepted from the client. */
  maxMessages: 16,
  /** Max characters per message; longer content is truncated. */
  maxCharsPerMessage: 600,
  /** Hard cap on model output tokens (server-pinned; client cannot raise it). */
  maxTokens: 320,
  /** Fixed sampling temperature (client cannot override). */
  temperature: 0.7,
  /** LLM call timeout in ms. */
  timeoutMs: 20_000,
} as const;

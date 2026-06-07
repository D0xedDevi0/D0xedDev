/**
 * Contract + unit tests for the Ask Devio chat widget.
 *
 * - Unit-tests the pure message-shaping helpers (kept in lockstep with the
 *   server guard at app/api/devio-chat/chat-guard.ts).
 * - Source-scans the widget + its mount so the public-facing wiring, safety
 *   disclaimer, and accessibility affordances can't silently regress.
 *
 * Run: npm run test:ask-devio-chat
 */
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import {
  ASK_DEVIO_LIMITS,
  appendMessage,
  buildChatRequestBody,
  isSendableInput,
  parseChatReply,
  sanitizeChatInput,
  type ChatMessage,
} from "../app/components/ask-devio-chat-lib";
import { DEVIO_CHAT_LIMITS } from "../app/api/devio-chat/chat-limits";

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

// ── Pure helper unit tests ────────────────────────────────────────────────
check("client limits stay in lockstep with the shared server source", () => {
  // Both sides import app/api/devio-chat/chat-limits.ts; this guards against
  // anyone reintroducing a divergent hard-coded client bound.
  assert.equal(
    ASK_DEVIO_LIMITS.maxInputChars,
    DEVIO_CHAT_LIMITS.maxCharsPerMessage,
  );
  assert.equal(ASK_DEVIO_LIMITS.maxMessages, DEVIO_CHAT_LIMITS.maxMessages);
});

check("sanitizeChatInput trims and clamps to the server char limit", () => {
  assert.equal(sanitizeChatInput("  hi  "), "hi");
  const long = "x".repeat(ASK_DEVIO_LIMITS.maxInputChars + 50);
  assert.equal(
    sanitizeChatInput(long).length,
    ASK_DEVIO_LIMITS.maxInputChars,
  );
});

check("isSendableInput rejects blank / whitespace-only input", () => {
  assert.equal(isSendableInput(""), false);
  assert.equal(isSendableInput("   \n  "), false);
  assert.equal(isSendableInput("gm"), true);
});

check("appendMessage ignores empty content and sanitizes/clamps message text", () => {
  const base: ChatMessage[] = [{ role: "assistant", content: "hi" }];
  assert.deepEqual(appendMessage(base, "user", "   "), base);
  assert.deepEqual(appendMessage(base, "user", "  yo  "), [
    { role: "assistant", content: "hi" },
    { role: "user", content: "yo" },
  ]);
  const long = "a".repeat(ASK_DEVIO_LIMITS.maxInputChars + 5);
  const appended = appendMessage(base, "assistant", long);
  assert.equal(
    appended[appended.length - 1]?.content.length,
    ASK_DEVIO_LIMITS.maxInputChars,
  );
});

check("appendMessage bounds history to maxMessages", () => {
  let history: ChatMessage[] = [];
  for (let i = 0; i < ASK_DEVIO_LIMITS.maxMessages + 8; i += 1) {
    history = appendMessage(history, "user", `m${i}`);
  }
  assert.equal(history.length, ASK_DEVIO_LIMITS.maxMessages);
  // Oldest entries are dropped; the most recent message is retained.
  assert.equal(
    history[history.length - 1]?.content,
    `m${ASK_DEVIO_LIMITS.maxMessages + 7}`,
  );
});

check("buildChatRequestBody drops empties, clamps text, and caps message count", () => {
  const long = "z".repeat(ASK_DEVIO_LIMITS.maxInputChars + 10);
  const msgs: ChatMessage[] = [
    { role: "user", content: "keep" },
    { role: "assistant", content: "   " },
    { role: "assistant", content: `  ${long}  ` },
  ];
  const body = buildChatRequestBody(msgs);
  assert.equal(body.messages.length, 2);
  assert.equal(body.messages[0]?.content, "keep");
  assert.equal(body.messages[1]?.content.length, ASK_DEVIO_LIMITS.maxInputChars);
});

check("parseChatReply surfaces text, errors, and a non-empty fallback", () => {
  assert.deepEqual(parseChatReply(true, { text: " yo " }), {
    text: "yo",
    degraded: false,
  });
  // Degraded flag is respected even on a 2xx body.
  assert.equal(parseChatReply(true, { text: "warming up", degraded: true }).degraded, true);
  // Non-2xx error bodies (429/400/503) still surface as a reply.
  const limited = parseChatReply(false, { error: "slow down" });
  assert.equal(limited.text, "slow down");
  assert.equal(limited.degraded, true);
  // Empty / unparseable payloads never render a blank bubble.
  assert.ok(parseChatReply(false, {}).text.length > 0);
  assert.equal(parseChatReply(false, {}).degraded, true);
});

// ── Source-scan contracts (UI wiring can't regress silently) ──────────────
async function scanSources() {
  const widget = await readFile("app/components/AskDevioChat.tsx", "utf-8");

  check("widget is a client component", () => {
    assert.match(widget, /^"use client";/, "must opt into client rendering");
  });

  check("widget POSTs to the hardened chat endpoint", () => {
    assert.match(widget, /fetch\(\s*["']\/api\/devio-chat["']/);
    assert.match(widget, /method:\s*["']POST["']/);
  });

  check("widget exposes accessible dialog + controls", () => {
    assert.match(widget, /role="dialog"/);
    assert.match(widget, /aria-label="Ask Devio chat"/);
    assert.match(widget, /aria-label="Send message"/);
    assert.match(widget, /aria-expanded=/);
  });

  check("widget keeps the no-financial-advice disclaimer", () => {
    assert.match(widget, /no financial advice/i);
  });

  check("widget disables send while loading or when input is blank", () => {
    assert.match(widget, /disabled=\{loading \|\| !isSendableInput\(input\)\}/);
  });

  check("widget reuses the Base design tokens", () => {
    assert.match(widget, /bg-gradient-base/);
    assert.match(widget, /border-base-blue/);
  });

  const shell = await readFile("app/components/ClientShell.tsx", "utf-8");
  check("widget is mounted site-wide via ClientShell", () => {
    assert.match(shell, /import AskDevioChat from/);
    assert.match(shell, /<AskDevioChat \/>/);
  });
}

scanSources()
  .then(() => console.log(`\nAsk Devio chat: ${passed} passed, 0 failed`))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

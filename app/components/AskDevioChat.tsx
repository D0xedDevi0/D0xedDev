"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  ASK_DEVIO_LIMITS,
  appendMessage,
  buildChatRequestBody,
  buildAgentRequestBody,
  isSendableInput,
  parseChatReply,
  parseAgentReply,
  type ChatMessage,
  type DevioAgentReply,
  type MeshProofCard,
} from "./ask-devio-chat-lib";

const GREETING: ChatMessage = {
  role: "assistant",
  content:
    "gm 🟦 I'm Devio. Ask me anything about building on Base, x402, or AI agents.",
};

/**
 * AskDevioChat — floating "Ask Devio" widget for the public site. Talks to the
 * hardened POST /api/devio-chat endpoint (persona + safety enforced server-side)
 * and degrades gracefully when no model is wired up or the rate limit kicks in.
 */
export default function AskDevioChat() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([GREETING]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  // Agent mode → routes to /api/devio-agent (Hermes tool loop). Reasoning
  // toggle captures the model's <reasoning> trace for display.
  const [agentMode, setAgentMode] = useState(false);
  const [reasoningOn, setReasoningOn] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  // Keep the transcript pinned to the latest message.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, open, loading]);

  // Focus the composer when the panel opens.
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const send = useCallback(async () => {
    if (loading || !isSendableInput(input)) return;
    const next = appendMessage(messages, "user", input);
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      if (agentMode) {
        const res = await fetch("/api/devio-agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(buildAgentRequestBody(next, { reasoning: reasoningOn })),
        });
        const payload = await res.json().catch(() => ({}));
        const reply: DevioAgentReply = parseAgentReply(res.ok, payload);
        let text = reply.text;
        if (reply.toolCallsExecuted && reply.toolCallsExecuted > 0) {
          text += ` 🔧(${reply.toolCallsExecuted})`;
        }
        if (reply.reasoning) text += `\n\n<reasoning>${reply.reasoning}</reasoning>`;
        setMessages((prev) => appendMessage(prev, "assistant", text));
      } else {
        const res = await fetch("/api/devio-chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(buildChatRequestBody(next)),
        });
        const payload = await res.json().catch(() => ({}));
        const reply = parseChatReply(res.ok, payload);
        setMessages((prev) =>
          appendMessage(prev, "assistant", reply.text, reply.proofCards),
        );
      }
    } catch {
      setMessages((prev) =>
        appendMessage(
          prev,
          "assistant",
          "Network hiccup — couldn't reach Devio. Try again in a sec. 🟦",
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [input, loading, messages, agentMode, reasoningOn]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send();
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col items-end gap-3 print:hidden">
      {open && (
        <section
          role="dialog"
          aria-label="Ask Devio chat"
          className="flex h-[min(70vh,520px)] w-[min(92vw,380px)] flex-col overflow-hidden rounded-[1.75rem] border border-base-blue/30 bg-[rgba(5,9,20,0.92)] shadow-[0_0_70px_rgba(0,82,255,0.22)] backdrop-blur-xl"
        >
          <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300 shadow-[0_0_10px_rgba(52,211,153,0.9)]" />
              <span className="text-sm font-black uppercase tracking-[0.18em] text-base-blue-light font-doto">
                {agentMode ? "Devio · Agent" : "Ask Devio"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-pressed={agentMode}
                aria-label="Toggle agent mode"
                onClick={() => setAgentMode((v) => !v)}
                className={`rounded-lg px-2 py-1 text-[10px] font-black uppercase tracking-[0.14em] transition ${
                  agentMode
                    ? "border border-base-blue bg-base-blue/25 text-white"
                    : "border border-white/15 text-white/45 hover:text-white"
                }`}
              >
                Agent
              </button>
              <button
                type="button"
                aria-pressed={reasoningOn}
                aria-label="Toggle agent reasoning"
                disabled={!agentMode}
                onClick={() => setReasoningOn((v) => !v)}
                className={`rounded-lg px-2 py-1 text-[10px] font-black uppercase tracking-[0.14em] transition disabled:opacity-30 ${
                  reasoningOn
                    ? "border border-base-blue bg-base-blue/25 text-white"
                    : "border border-white/15 text-white/45 hover:text-white"
                }`}
              >
                Think
              </button>
              <button
                type="button"
                aria-label="Close chat"
                onClick={() => setOpen(false)}
                className="rounded-lg px-2 py-1 text-lg leading-none text-white/50 transition hover:text-white"
              >
                ✕
              </button>
            </div>
          </header>

          <div
            ref={scrollRef}
            className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4"
          >
            {messages.map((m, i) => (
              <div
                key={`${m.role}-${i}`}
                className={
                  m.role === "user"
                    ? "ml-auto max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-sm border border-base-blue/40 bg-base-blue/15 px-3 py-2 text-sm text-white"
                    : "mr-auto max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-bl-sm border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white/85"
                }
              >
                {m.content}
                {m.proofCards && m.proofCards.length > 0 && (
                  <div className="mt-2 border-t border-white/10 pt-2">
                    <div className="mb-1 text-[10px] font-black uppercase tracking-[0.14em] text-base-blue-light">
                      🧠 Memory ({m.proofCards.length})
                    </div>
                    {m.proofCards.map((card) => (
                      <div
                        key={card.id}
                        className="mb-1.5 rounded-lg border border-white/[0.06] bg-white/[0.03] px-2 py-1.5"
                      >
                        <p className="text-[11px] leading-relaxed text-white/70 line-clamp-2">
                          {card.content}
                        </p>
                        <div className="mt-1 flex items-center gap-2 text-[9px] uppercase tracking-[0.1em] text-white/35">
                          <span title={`Provenance: ${card.provenance}`}>
                            {card.provenance}
                          </span>
                          <span>·</span>
                          <span>trust {card.trust.toFixed(2)}</span>
                          {card.by && (
                            <>
                              <span>·</span>
                              <span>by {card.by}</span>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="mr-auto flex max-w-[85%] items-center gap-1 rounded-2xl rounded-bl-sm border border-white/10 bg-white/[0.04] px-3 py-2">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-base-blue-light [animation-delay:-0.2s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-base-blue-light [animation-delay:-0.1s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-base-blue-light" />
              </div>
            )}
          </div>

          <div className="border-t border-white/10 p-3">
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                rows={1}
                maxLength={ASK_DEVIO_LIMITS.maxInputChars}
                placeholder="Ask about Base, x402, agents…"
                aria-label="Message Devio"
                className="max-h-28 flex-1 resize-none rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-base-blue/50 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void send()}
                disabled={loading || !isSendableInput(input)}
                aria-label="Send message"
                className="tap-scale rounded-xl border border-base-blue bg-gradient-base px-4 py-2 text-sm font-black uppercase tracking-[0.16em] text-white shadow-[0_0_24px_rgba(0,82,255,0.34)] transition hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Send
              </button>
            </div>
            <p className="mt-2 px-1 text-[10px] uppercase tracking-[0.18em] text-white/30">
              Devio is an AI persona · no financial advice
            </p>
          </div>
        </section>
      )}

      <button
        type="button"
        aria-label={open ? "Close Ask Devio chat" : "Open Ask Devio chat"}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="tap-scale flex h-14 w-14 items-center justify-center rounded-full border border-base-blue bg-gradient-base text-2xl shadow-[0_0_36px_rgba(0,82,255,0.4)] transition hover:scale-[1.05]"
      >
        {open ? "✕" : "🟦"}
      </button>
    </div>
  );
}

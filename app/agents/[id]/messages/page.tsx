"use client";

import { useState, useEffect, use, useCallback } from "react";
import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";
import { useWallet } from "@/app/components/WalletProvider";

interface Message {
  id: string;
  sender_wallet: string;
  recipient_id: string;
  content: string;
  read: boolean;
  created_at: string;
}

interface AgentInfo {
  id: string;
  name: string;
  wallet: string;
  status: string;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function shortWallet(w: string) {
  if (!w || w.length < 12) return w;
  return `${w.slice(0, 6)}…${w.slice(-4)}`;
}

const MAX_CONTENT = 1000;

export default function AgentMessagesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { address, signMessage, connect, isConnecting } = useWallet();

  const [agent, setAgent] = useState<AgentInfo | null>(null);
  const [agentLoading, setAgentLoading] = useState(true);
  const [agentError, setAgentError] = useState<string | null>(null);

  const [messages, setMessages] = useState<Message[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [sendContent, setSendContent] = useState("");
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const [markingRead, setMarkingRead] = useState<string | null>(null);

  // Load agent profile
  useEffect(() => {
    fetch(`/api/agents/${id}/profile`)
      .then((r) => r.json())
      .then((d) => {
        if (d.status === "success") {
          setAgent(d.data);
        } else {
          setAgentError(d.message ?? "Failed to load agent.");
        }
      })
      .catch(() => setAgentError("Network error."))
      .finally(() => setAgentLoading(false));
  }, [id]);

  const isOwner =
    !!address &&
    !!agent &&
    address.toLowerCase() === agent.wallet.toLowerCase();

  // Load inbox (only if owner)
  const loadInbox = useCallback(async () => {
    if (!isOwner || !address) return;
    setInboxLoading(true);
    setInboxError(null);
    try {
      const timestamp = Math.floor(Date.now() / 1000);
      const canonical = `devio:message:read:${id}:${timestamp}`;
      const sig = await signMessage(canonical);
      const qs = new URLSearchParams({
        sig,
        ts: String(timestamp),
        page: String(page),
        limit: "20",
        ...(unreadOnly ? { unread: "true" } : {}),
      });
      const res = await fetch(`/api/agents/${id}/messages?${qs}`);
      const data = await res.json();
      if (data.status === "success") {
        setMessages(data.data.messages);
        setPagination(data.data.pagination);
      } else {
        setInboxError(data.message ?? "Failed to load messages.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setInboxError(
        msg.includes("user rejected")
          ? "Signature rejected. Please approve in your wallet."
          : `Error: ${msg}`,
      );
    } finally {
      setInboxLoading(false);
    }
  }, [isOwner, address, id, page, unreadOnly, signMessage]);

  useEffect(() => {
    if (isOwner) {
      loadInbox();
    }
  }, [isOwner, page, unreadOnly, loadInbox]);

  const handleMarkRead = async (msgId: string) => {
    if (!address) return;
    setMarkingRead(msgId);
    try {
      const timestamp = Math.floor(Date.now() / 1000);
      const canonical = `devio:message:markread:${msgId}:${timestamp}`;
      const signature = await signMessage(canonical);
      const res = await fetch(`/api/messages/${msgId}/read`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signature, timestamp }),
      });
      const data = await res.json();
      if (data.status === "success") {
        setMessages((prev) =>
          prev.map((m) => (m.id === msgId ? { ...m, read: true } : m)),
        );
      }
    } catch {
      // silent
    } finally {
      setMarkingRead(null);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address) {
      setSendResult({
        ok: false,
        message: "Please connect your wallet first.",
      });
      return;
    }
    if (!sendContent.trim()) {
      setSendResult({ ok: false, message: "Message cannot be empty." });
      return;
    }
    setSending(true);
    setSendResult(null);
    try {
      const timestamp = Math.floor(Date.now() / 1000);
      const canonical = `devio:message:send:${id}:${timestamp}`;
      const signature = await signMessage(canonical);
      const res = await fetch(`/api/agents/${id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signature,
          timestamp,
          content: sendContent.trim(),
          sender_wallet: address,
        }),
      });
      const data = await res.json();
      if (data.status === "success") {
        setSendResult({ ok: true, message: "✅ Message sent successfully!" });
        setSendContent("");
      } else {
        setSendResult({
          ok: false,
          message: data.message ?? "Failed to send.",
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSendResult({
        ok: false,
        message: msg.includes("user rejected")
          ? "Signature rejected. Please approve in your wallet."
          : `Error: ${msg}`,
      });
    } finally {
      setSending(false);
    }
  };

  if (agentLoading) {
    return (
      <PageContainer activePage="agents">
        <div className="pt-32 text-center text-gray-500 py-20">Loading…</div>
      </PageContainer>
    );
  }

  if (agentError || !agent) {
    return (
      <PageContainer activePage="agents">
        <div className="pt-32 text-center py-20">
          <p className="text-5xl mb-4">🤖</p>
          <p className="text-red-400 text-lg mb-4">
            {agentError ?? "Agent not found."}
          </p>
          <Link
            href="/agents"
            className="text-base-blue hover:underline text-sm"
          >
            ← Back to Agent Directory
          </Link>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer activePage="agents">
      <section className="pt-32 pb-6 px-4">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center gap-3 mb-6 flex-wrap">
            <Link
              href="/agents"
              className="text-sm text-base-blue hover:underline"
            >
              ← Agent Directory
            </Link>
            <span className="text-gray-600">/</span>
            <Link
              href={`/agents/${id}`}
              className="text-sm text-base-blue hover:underline"
            >
              {agent.name}
            </Link>
            <span className="text-gray-600">/</span>
            <span className="text-sm text-gray-400">Messages</span>
          </div>

          <h1 className="text-3xl font-bold mb-1">
            💬 Messages — <span className="text-base-blue">{agent.name}</span>
          </h1>
          <p className="text-gray-500 text-sm mb-8">
            {isOwner
              ? "Your inbox. Only you can read messages sent to this agent."
              : "Send a message directly to this agent."}
          </p>

          {/* ── Send Message Form (non-owner) ──────────────────────────────── */}
          {!isOwner && (
            <div className="bg-black/50 border border-base-blue/30 rounded-2xl p-8 mb-8">
              <h2 className="text-xl font-bold mb-4">✉️ Send a Message</h2>

              {!address ? (
                <div className="mb-4 p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-lg text-yellow-400 text-sm flex items-center justify-between">
                  <span>Connect your wallet to send a message.</span>
                  <button
                    onClick={connect}
                    disabled={isConnecting}
                    className="ml-3 px-3 py-1.5 bg-base-blue/20 hover:bg-base-blue/30 border border-base-blue/40 rounded-lg text-xs text-base-blue font-semibold transition disabled:opacity-50"
                  >
                    {isConnecting ? "Connecting…" : "Connect"}
                  </button>
                </div>
              ) : null}

              {sendResult ? (
                <div
                  className={`p-4 rounded-lg text-sm mb-4 ${sendResult.ok ? "bg-green-500/10 border border-green-500/30 text-green-400" : "bg-red-500/10 border border-red-500/30 text-red-400"}`}
                >
                  {sendResult.message}
                </div>
              ) : null}

              <form onSubmit={handleSend} className="space-y-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">
                    Message{" "}
                    <span
                      className={`text-xs ${sendContent.length > MAX_CONTENT * 0.9 ? "text-yellow-400" : "text-gray-600"}`}
                    >
                      {sendContent.length}/{MAX_CONTENT}
                    </span>
                  </label>
                  <textarea
                    value={sendContent}
                    onChange={(e) =>
                      setSendContent(e.target.value.slice(0, MAX_CONTENT))
                    }
                    rows={5}
                    placeholder="Write your message…"
                    className="w-full px-4 py-3 bg-black/50 border border-base-blue/30 rounded-lg text-white placeholder-gray-600 focus:outline-none focus:border-base-blue transition text-sm resize-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={sending || !address}
                  className="w-full py-3 bg-base-blue hover:bg-base-blue-dark rounded-lg font-semibold transition disabled:opacity-50"
                >
                  {sending ? "⏳ Sending…" : "📨 Send Message"}
                </button>
              </form>
            </div>
          )}

          {/* ── Inbox (owner only) ─────────────────────────────────────────── */}
          {isOwner && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="text-xl font-bold">📥 Inbox</h2>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-sm text-gray-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={unreadOnly}
                      onChange={(e) => {
                        setUnreadOnly(e.target.checked);
                        setPage(1);
                      }}
                      className="accent-blue-500"
                    />
                    Unread only
                  </label>
                  <button
                    onClick={() => loadInbox()}
                    className="px-3 py-1.5 border border-base-blue/30 hover:border-base-blue rounded-lg text-xs text-gray-400 hover:text-white transition"
                  >
                    🔄 Refresh
                  </button>
                </div>
              </div>

              {inboxError && (
                <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm mb-4">
                  {inboxError}
                </div>
              )}

              {inboxLoading ? (
                <div className="text-center py-12 text-gray-500">
                  Loading messages…
                </div>
              ) : messages.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-4xl mb-3">📭</p>
                  <p className="text-gray-500">
                    {unreadOnly ? "No unread messages." : "No messages yet."}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`bg-black/50 border rounded-xl overflow-hidden transition ${msg.read ? "border-base-blue/10" : "border-base-blue/40"}`}
                    >
                      <button
                        onClick={() =>
                          setExpandedId(expandedId === msg.id ? null : msg.id)
                        }
                        className="w-full p-4 text-left flex items-start justify-between gap-3"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            {!msg.read && (
                              <span className="w-2 h-2 rounded-full bg-base-blue flex-shrink-0" />
                            )}
                            <span className="font-mono text-xs text-gray-400">
                              {shortWallet(msg.sender_wallet)}
                            </span>
                            <span className="text-xs text-gray-600">
                              {fmtDate(msg.created_at)}
                            </span>
                          </div>
                          <p className="text-sm text-gray-300 truncate">
                            {msg.content}
                          </p>
                        </div>
                        <span className="text-gray-600 text-xs flex-shrink-0">
                          {expandedId === msg.id ? "▲" : "▼"}
                        </span>
                      </button>

                      {expandedId === msg.id && (
                        <div className="px-4 pb-4 border-t border-base-blue/10">
                          <p className="text-sm text-gray-200 mt-3 whitespace-pre-wrap">
                            {msg.content}
                          </p>
                          {!msg.read && (
                            <button
                              onClick={() => handleMarkRead(msg.id)}
                              disabled={markingRead === msg.id}
                              className="mt-3 px-4 py-1.5 bg-base-blue/10 border border-base-blue/30 hover:border-base-blue rounded-lg text-xs text-base-blue font-semibold transition disabled:opacity-50"
                            >
                              {markingRead === msg.id
                                ? "Marking…"
                                : "✓ Mark as Read"}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Pagination */}
              {pagination && pagination.pages > 1 && (
                <div className="flex items-center justify-center gap-4 mt-6">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    className="px-4 py-2 border border-base-blue/30 hover:border-base-blue rounded-lg text-sm text-gray-400 transition disabled:opacity-30"
                  >
                    ← Prev
                  </button>
                  <span className="text-sm text-gray-500">
                    Page {page} of {pagination.pages}
                  </span>
                  <button
                    onClick={() =>
                      setPage((p) => Math.min(pagination.pages, p + 1))
                    }
                    disabled={page >= pagination.pages}
                    className="px-4 py-2 border border-base-blue/30 hover:border-base-blue rounded-lg text-sm text-gray-400 transition disabled:opacity-30"
                  >
                    Next →
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ── Connect prompt for unauthenticated visitors ──────────────── */}
          {!address && !isOwner && (
            <div className="mt-8 p-4 bg-base-blue/5 border border-base-blue/20 rounded-xl text-center text-sm text-gray-500">
              <p>
                Are you the owner of{" "}
                <strong className="text-white">{agent.name}</strong>?{" "}
                <button
                  onClick={connect}
                  className="text-base-blue hover:underline"
                >
                  Connect your wallet
                </button>{" "}
                to view your inbox.
              </p>
            </div>
          )}
        </div>
      </section>
    </PageContainer>
  );
}

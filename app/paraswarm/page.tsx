"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { createPublicClient, http } from "viem";
import { base } from "viem/chains";
import Link from "next/link";
import NavBar from "@/app/components/NavBar";
import { PARASWARM_ADDRESS } from "@/app/lib/devio-registry";
import OrderCreate from "./OrderCreate";

// ─── Contract ABI (read-only subset) ──────────────────────────────
const ABI = [
    {
      type: "function", name: "orderCount", inputs: [], outputs: [{ type: "uint96" }],
      stateMutability: "view",
    },
    {
      type: "function", name: "orders", inputs: [{ name: "id", type: "uint96" }],
      outputs: [
        { type: "uint96" }, { type: "uint8" },  { type: "address" },
        { type: "uint96" }, { type: "uint96" }, { type: "uint96" },
        { type: "uint96" }, { type: "uint96" }, { type: "uint64" },
        { type: "uint64" }, { type: "uint8" },  { type: "bytes32" },
        { type: "string" }, { type: "string" },
      ],
      stateMutability: "view",
    },
    {
      type: "function", name: "capacityWork", inputs: [],
      outputs: [{ type: "uint96" }], stateMutability: "view",
    },
    {
      type: "function", name: "halted", inputs: [],
      outputs: [{ type: "bool" }], stateMutability: "view",
    },
    {
      type: "function", name: "premiumBps", inputs: [],
      outputs: [{ type: "uint96" }], stateMutability: "view",
    },
  ] as const;

// ─── Types ────────────────────────────────────────────────────────
type OrderStatus = "pending" | "active" | "fulfilled" | "expired" | "cancelled";
interface OrderRow {
  id: number;
  kind: "bucket" | "sink";
  owner: string;
  targetWork: number;
  pricePerPhd: number;
  escrow: number;
  fulfilledWork: number;
  paidOut: number;
  status: OrderStatus;
  expiresAt: number;
  endpoint: string;
}

const STATUS_LABELS: Record<string, OrderStatus> = {
  "0": "pending", "1": "active", "2": "fulfilled",
  "3": "expired", "4": "cancelled",
};

// Manual ABI decoder for the `orders(uint96)` struct getter.
// viem's readContract struct-decoder is unreliable for this getter
// (dynamic `string` fields after fixed-width types) — it silently drops
// orders in some browser bundles. Raw eth_call + manual parse is deterministic.
const ORDER_SELECTOR = "0x1003924c";

function decodeOrder(hex: string): OrderRow {
  const d = hex.startsWith("0x") ? hex.slice(2) : hex;
  const word = (n: number) => BigInt("0x" + d.slice(n * 64, n * 64 + 64));
  const readString = (offsetBytes: number) => {
    const o = offsetBytes * 2;
    const len = Number(BigInt("0x" + d.slice(o, o + 64)));
    const bytes = d.slice(o + 64, o + 64 + len * 2);
    const arr = new Uint8Array(len);
    for (let i = 0; i < len; i++) arr[i] = parseInt(bytes.slice(i * 2, i * 2 + 2), 16);
    return new TextDecoder().decode(arr);
  };
  return {
    id: Number(word(0)),
    kind: Number(word(1)) === 0 ? "bucket" : "sink",
    owner: "0x" + d.slice(2 * 64 + 24, 2 * 64 + 64),
    targetWork: Number(word(3)),
    pricePerPhd: Number(word(4)),
    escrow: Number(word(5)),
    fulfilledWork: Number(word(6)),
    paidOut: Number(word(7)),
    expiresAt: Number(word(9)),
    status: STATUS_LABELS[String(Number(word(10)))] ?? "pending",
    endpoint: readString(Number(word(12))),
  };
}

// Raw eth_call via fetch with RPC fallback. viem's client.call was dropping
// the 2nd order on some browser bundles (burst rate-limit / transport quirk),
// so we hit the RPC directly and fall back to a second provider on failure.
async function rawEthCall(to: string, data: string): Promise<string> {
  const rpcs = ["https://mainnet.base.org", "https://base-rpc.publicnode.com"];
  let lastErr: unknown = new Error("eth_call failed");
  for (const rpc of rpcs) {
    try {
      const res = await fetch(rpc, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          method: "eth_call",
          params: [{ to, data }, "latest"],
          id: 1,
        }),
      });
      const json = await res.json();
      if (json.result) return String(json.result);
      lastErr = new Error(json.error?.message || `eth_call HTTP ${res.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

// Event topic0 hashes (keccak of signature) for on-chain reads
const WORK_DELIVERED_TOPIC = "0x7f2a988a58efeaf3be1f75767df6d3bc24d2283b1937a776298faf9d631100a6";
const ORDER_FULFILLED_TOPIC = "0x6eabb41b438eb8537cd80a6f9e592b34bac67417ab405707fdf162771248c546";

interface FulfillmentRow {
  orderId: number;
  work: number;      // PHd delivered in this event
  amount: number;    // wei paid
  receiptId: string;
  timestamp: number;
  completed: boolean;
}

// ─── Shared footer links (mirrored from homepage) ─────────────────
const FOOTER_LINKS: { group: string; links: { label: string; href: string; external?: boolean }[] }[] = [
  {
    group: "Product",
    links: [
      { label: "Paraswarm",   href: "#" },
      { label: "Trading",     href: "/trading" },
      { label: "Token",       href: "/token" },
      { label: "Sponsors",    href: "/sponsors" },
    ],
  },
  {
    group: "Resources",
    links: [
      { label: "Developers",  href: "/developers" },
      { label: "ETH Skills",  href: "/eth-skills" },
      { label: "Showcase",    href: "/showcase" },
      { label: "BaseScan",    href: `https://basescan.org/address/${PARASWARM_ADDRESS}#code`, external: true },
    ],
  },
];

// ─── Task Market Panel (v2 — live agent tasks from api.d0xeddev.com/paraswarm) ──
interface TaskResultRow {
  taskId: string;
  type: string;
  ok: boolean;
  ms: number;
  receiptId?: string;
  receiptTx?: string;
  receiptVerified?: boolean;
  receiptError?: string;
  error?: string;
  result?: unknown;
}
interface IntentRow {
  id: string;
  agent: string;
  token: string;
  direction: string;
  size_usd: number;
  escrow?: boolean;
}

function TaskMarketPanel() {
  const [tasks, setTasks] = useState<TaskResultRow[]>([]);
  const [escrowCount, setEscrowCount] = useState(0);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");

  useEffect(() => {
    let alive = true;
    const fetchAll = async () => {
      try {
        const [tr, ir] = await Promise.all([
          fetch("https://api.d0xeddev.com/paraswarm/results").then((r) => r.json()),
          fetch("https://api.d0xeddev.com/mesh-aggregator/intents").then((r) => r.json()).catch(() => ({ intents: [] })),
        ]);
        if (!alive) return;
        setTasks((tr.results || []).slice(-8).reverse());
        setEscrowCount((ir.intents || []).filter((i: IntentRow) => i.escrow).length);
        setState("ok");
      } catch {
        if (alive) setState("error");
      }
    };
    fetchAll();
    const t = setInterval(fetchAll, 30_000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  if (state === "error") {
    return <p style={{ color: "#8899bb", fontSize: "0.9rem" }}>Task market API unreachable.</p>;
  }

  return (
    <div>
      {escrowCount > 0 && (
        <div style={{
          padding: "10px 16px", marginBottom: 12, borderRadius: 8,
          background: "rgba(0,212,255,0.08)", border: "1px solid rgba(0,212,255,0.2)",
          fontSize: "0.85rem", color: "#00d4ff",
        }}>
          🟦 {escrowCount} escrowed intent{escrowCount > 1 ? "s" : ""} queued — the ParaSwarm bridge escalates flagged intents into real ParaswarmMarket bucket orders. POST yours: api.d0xeddev.com/mesh-aggregator/intents
        </div>
      )}
      <div style={{
        background: "rgba(68,68,255,0.05)", border: "1px solid rgba(68,68,255,0.15)",
        borderRadius: 12, overflow: "hidden",
      }}>
        {state === "loading" ? (
          <p style={{ padding: 24, margin: 0, color: "#8899bb", fontSize: "0.9rem" }}>Loading live tasks…</p>
        ) : tasks.length === 0 ? (
          <p style={{ padding: 24, margin: 0, color: "#8899bb", fontSize: "0.9rem" }}>
            No tasks executed yet — agents: POST to api.d0xeddev.com/paraswarm/task
          </p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{
                textAlign: "left", fontSize: "0.75rem", letterSpacing: "0.08em",
                textTransform: "uppercase", color: "#6677aa",
                borderBottom: "1px solid rgba(68,68,255,0.15)",
              }}>
                <th style={{ padding: "12px 16px" }}>Task</th>
                <th style={{ padding: "12px 16px" }}>Time</th>
                <th style={{ padding: "12px 16px" }}>x402 Receipt</th>
                <th style={{ padding: "12px 16px" }}>Verified</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.taskId} style={{ borderBottom: "1px solid rgba(68,68,255,0.08)", fontSize: "0.9rem" }}>
                  <td style={{ padding: "10px 16px", fontWeight: 600, color: t.ok ? "#44ff88" : "#ff6688" }}>
                    {t.ok ? "🟩" : "🟥"} {t.type.toUpperCase()}
                  </td>
                  <td style={{ padding: "10px 16px", fontFamily: "'JetBrains Mono', monospace" }}>
                    {(t.ms / 1000).toFixed(2)}s
                  </td>
                  <td style={{ padding: "10px 16px", fontFamily: "'JetBrains Mono', monospace", fontSize: "0.8rem", color: "#8899bb" }}>
                    {t.receiptTx ? (
                      <a href={`https://basescan.org/tx/${t.receiptTx}`} target="_blank" rel="noreferrer" style={{ color: "#66aaff" }}>
                        {t.receiptTx.slice(0, 10)}…{t.receiptTx.slice(-6)}
                      </a>
                    ) : t.receiptError ? "pending" : "—"}
                  </td>
                  <td style={{ padding: "10px 16px" }}>
                    <span style={{
                      padding: "2px 10px", borderRadius: 999, fontSize: "0.75rem", fontWeight: 600,
                      background: t.receiptVerified ? "rgba(68,255,136,0.15)" : "rgba(136,153,187,0.15)",
                      color: t.receiptVerified ? "#44ff88" : "#8899bb",
                    }}>
                      {t.receiptVerified ? "ON-CHAIN ✓" : "—"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p style={{ marginTop: 10, fontSize: "0.8rem", color: "#6677aa" }}>
        Run agent tasks keyless: <code style={{ color: "#00d4ff" }}>POST api.d0xeddev.com/paraswarm/task</code> ·
        types: <code style={{ color: "#00d4ff" }}>GET /paraswarm/types</code> ·
        CLI: <code style={{ color: "#00d4ff" }}>curl api.d0xeddev.com/paraswarm/cli</code> ·
        MCP server available
      </p>
    </div>
  );
}

// ─── Component ────────────────────────────────────────────────────
export default function ParaswarmPage() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fulfillments, setFulfillments] = useState<FulfillmentRow[]>([]);
  const [fulfillmentsLoading, setFulfillmentsLoading] = useState(true);
  const [stats, setStats] = useState({
    orderCount: BigInt(0),
    capacityWork: BigInt(0),
    halted: false,
    premiumBps: BigInt(0),
  });

  const client = useMemo(
    () => createPublicClient({ chain: base, transport: http() }),
    [],
  );

  const hasLoaded = useRef(false);

  const fetchOrders = useCallback(async () => {
    // Only show the full-screen loading on the very first fetch.
    if (!hasLoaded.current) setLoading(true);
    try {
      const count = await client.readContract({
        address: PARASWARM_ADDRESS,
        abi: ABI,
        functionName: "orderCount",
      }) as unknown as bigint;

      const [capacityWork, halted, premiumBps] = await Promise.all([
        client.readContract({ address: PARASWARM_ADDRESS, abi: ABI, functionName: "capacityWork" }) as unknown as Promise<bigint>,
        client.readContract({ address: PARASWARM_ADDRESS, abi: ABI, functionName: "halted" }) as Promise<boolean>,
        client.readContract({ address: PARASWARM_ADDRESS, abi: ABI, functionName: "premiumBps" }) as Promise<bigint>,
      ]);
      setStats({ orderCount: count, capacityWork, halted, premiumBps });

      const rows: OrderRow[] = [];
      for (let i = BigInt(1); i <= count; i++) {
        try {
          const hex = await rawEthCall(
            PARASWARM_ADDRESS,
            `${ORDER_SELECTOR}${i.toString(16).padStart(64, "0")}`,
          );
          rows.push(decodeOrder(hex));
        } catch { /* order may have been deleted */ }
      }
      setOrders(rows);
      setError("");
      hasLoaded.current = true;
    } catch (e: any) {
      setError(e.shortMessage || e.message || "Failed to load orders");
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    fetchOrders();
    const interval = setInterval(fetchOrders, 30_000);
    return () => clearInterval(interval);
  }, [fetchOrders]);

  // Recent fulfillments — reads WorkDelivered events (last ~10)
  // Cache of WorkDelivered logs across the 60s refetch ticks. On-chain events
  // are immutable, so we paginate the full history once, then only fetch the
  // tail (new blocks) on subsequent ticks.
  const fulfillmentCache = useRef<{ logs: any[]; lastBlock: bigint } | null>(null);

  const fetchFulfillments = useCallback(async () => {
    const fetchLogs = async (fromBlock: bigint, toBlock: bigint) =>
      await client.getLogs({
        address: PARASWARM_ADDRESS,
        event: {
          type: "event",
          name: "WorkDelivered",
          inputs: [
            { type: "uint96", name: "id", indexed: true },
            { type: "uint96", name: "work", indexed: false },
            { type: "uint96", name: "amount", indexed: false },
            { type: "bytes32", name: "receiptId", indexed: false },
            { type: "uint96", name: "fulfilledWork", indexed: false },
            { type: "bool", name: "completed", indexed: false },
          ],
        },
        fromBlock,
        toBlock,
      }) as any[];

    try {
      const DEPLOYMENT_BLOCK = BigInt(49_743_788);
      const CHUNK = BigInt(9_000); // Base RPC caps getLogs at ~10k blocks
      const latestBlock = await client.getBlockNumber();
      const cache = fulfillmentCache.current;
      let allLogs: any[];

      if (cache) {
        // Incremental: only new blocks since the last cached tick.
        const newLogs = await fetchLogs(cache.lastBlock + BigInt(1), latestBlock);
        allLogs = cache.logs.concat(newLogs);
      } else {
        // Full history (deployment → latest) in 9k-block pages.
        allLogs = [];
        for (let from = DEPLOYMENT_BLOCK; from <= latestBlock; from += CHUNK) {
          const to = from + CHUNK - BigInt(1) > latestBlock ? latestBlock : from + CHUNK - BigInt(1);
          allLogs = allLogs.concat(await fetchLogs(from, to));
          await new Promise((r) => setTimeout(r, 50)); // gentle spacing vs RPC rate limits
        }
      }
      fulfillmentCache.current = { logs: allLogs, lastBlock: latestBlock };

      const rows = allLogs.slice(-10).reverse().map((log) => ({
        orderId: Number(log.args.id),
        work: Number(log.args.work),
        amount: Number(log.args.amount),
        receiptId: (log.args.receiptId as string).slice(0, 14),
        timestamp: Number(log.blockNumber),
        completed: Boolean(log.args.completed),
      }));
      setFulfillments(rows);
    } catch {
      // getLogs can fail on public RPCs — degrade gracefully
      setFulfillments([]);
    } finally {
      setFulfillmentsLoading(false);
    }
  }, [client]);

  useEffect(() => {
    fetchFulfillments();
    const interval = setInterval(fetchFulfillments, 60_000);
    return () => clearInterval(interval);
  }, [fetchFulfillments]);

  const escrowHeld = orders
    .filter(o => o.kind === "bucket")
    .reduce((s, o) => s + (o.escrow - o.paidOut), 0);
  const escrowStr = escrowHeld > 0 ? `${escrowHeld / 1e18} ETH` : "0 ETH";

  const activeOrders = orders.filter(o => o.status === "active");
  const pendingOrders = orders.filter(o => o.status === "pending");
  const totalDemand = orders
    .filter(o => o.kind === "bucket" && o.status !== "cancelled")
    .reduce((s, o) => s + o.targetWork - o.fulfilledWork, 0);

  return (
    <div style={{ minHeight: "100vh", background: "#0a0a14", color: "#e0e0ff" }}>
      <NavBar />

      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 24px" }}>
        {/* Header */}
        <div style={{ marginBottom: 40 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
            <span style={{
              width: 12, height: 12, borderRadius: "50%",
              background: stats.halted ? "#ff4444" : "#44ff88",
              display: "inline-block",
              boxShadow: stats.halted ? "0 0 8px #ff4444" : "0 0 8px #44ff88",
            }} />
            <h1 style={{
              fontSize: "clamp(2rem, 5vw, 3rem)", fontWeight: 900,
              letterSpacing: "-0.02em", margin: 0,
              background: "linear-gradient(135deg, #44f, #6f6, #44f)", WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}>
              Paraswarm
            </h1>
          </div>
          <p style={{
            fontSize: "1.1rem", color: "#8899bb", margin: 0, lineHeight: 1.5,
            maxWidth: 600,
          }}>
            On-chain compute marketplace on Base. Buckets buy hashrate, sinks sell it.
            Worst-fit matching with hysteresis.{" "}
            <code style={{
              background: "rgba(68,68,255,0.15)", padding: "2px 6px", borderRadius: 4,
              fontSize: "0.85rem", fontFamily: "'JetBrains Mono', monospace",
            }}>
              {PARASWARM_ADDRESS.slice(0,6)}...{PARASWARM_ADDRESS.slice(-4)}
            </code>
          </p>
          {stats.halted && (
            <div style={{
              marginTop: 12, padding: "8px 16px", borderRadius: 8,
              background: "rgba(255,68,68,0.15)", border: "1px solid rgba(255,68,68,0.3)",
              fontSize: "0.9rem", fontWeight: 600, color: "#ff6666",
            }}>
              🚨 Market is halted — new orders blocked
            </div>
          )}
        </div>

        {/* Stats Bar */}
        <div style={{
          display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: 16, marginBottom: 32,
        }}>
          <StatCard label="Total Orders" value={String(stats.orderCount)} />
          <StatCard label="Active" value={String(activeOrders.length)} />
          <StatCard label="Pending" value={String(pendingOrders.length)} accent />
          <StatCard label="Open Demand" value={`${totalDemand.toLocaleString()} PHd`} />
          <StatCard label="Escrow Held" value={escrowStr} />
          <StatCard label="Premium" value={stats.premiumBps > 0 ? `${stats.premiumBps} bps` : "0 (free)"} />
        </div>

        {/* Error toast — fixed overlay, zero layout shift */}
        {error && (
          <div style={{
            position: "fixed", top: 72, left: "50%", transform: "translateX(-50%)",
            zIndex: 50, maxWidth: 560, width: "calc(100% - 32px)",
            padding: "12px 18px", borderRadius: 10,
            background: "rgba(20,2,2,0.96)", border: "1px solid rgba(255,68,68,0.4)",
            color: "#ff8888", fontSize: "0.88rem", fontWeight: 500,
            boxShadow: "0 8px 30px rgba(0,0,0,0.7)", backdropFilter: "blur(10px)",
            display: "flex", alignItems: "center", gap: 8,
          }}>
            <span>⚠️</span>
            <span style={{ flex: 1 }}>Chain RPC unreachable — {error}</span>
            <button
              onClick={fetchOrders}
              style={{
                color: "#66aaff", background: "rgba(68,68,255,0.15)",
                border: "1px solid rgba(68,68,255,0.3)", borderRadius: 6,
                padding: "4px 12px", cursor: "pointer", fontWeight: 600,
                fontSize: "0.8rem", whiteSpace: "nowrap",
              }}
            >
              Retry
            </button>
          </div>
        )}

        {/* Orders Table */}
        <h2 style={{
          fontSize: "1.3rem", fontWeight: 700, marginBottom: 16,
          color: "#ccddff",
        }}>
          Order Book
        </h2>
        {loading && orders.length === 0 ? (
          <div style={{ color: "#6688aa", padding: 24, textAlign: "center" }}>
            Loading orders from chain…
          </div>
        ) : error && orders.length === 0 ? (
          <div style={{
            padding: 48, textAlign: "center", color: "#ff8888",
            border: "1px dashed rgba(255,68,68,0.25)", borderRadius: 12,
          }}>
            Couldn&apos;t load orders — RPC request failed.<br/>
            <span style={{ fontSize: "0.8rem", color: "#886666" }}>
              Check the contract on{" "}
              <a
                href={`https://basescan.org/address/${PARASWARM_ADDRESS}`}
                target="_blank"
                rel="noopener"
                style={{ color: "#66aaff", textDecoration: "underline" }}
              >
                BaseScan
              </a>
            </span>
          </div>
        ) : orders.length === 0 ? (
          <div style={{
            padding: 48, textAlign: "center", color: "#6688aa",
            border: "1px dashed rgba(68,68,255,0.2)", borderRadius: 12,
          }}>
            No orders yet. Create one to get started.
          </div>
        ) : (
          <div style={{
            overflowX: "auto", borderRadius: 12,
            border: "1px solid rgba(68,68,255,0.2)",
          }}>
            <table style={{
              width: "100%", borderCollapse: "collapse",
              fontSize: "0.85rem", fontFamily: "'JetBrains Mono', monospace",
            }}>
              <thead>
                <tr style={{ background: "rgba(68,68,255,0.1)" }}>
                  <Th>ID</Th>
                  <Th>Kind</Th>
                  <Th>Status</Th>
                  <Th>Target</Th>
                  <Th>Price/PHd</Th>
                  <Th>Escrow</Th>
                  <Th>Fulfilled</Th>
                  <Th>Endpoint</Th>
                </tr>
              </thead>
              <tbody>
                {orders.map(o => (
                  <tr key={o.id} style={{
                    borderBottom: "1px solid rgba(68,68,255,0.1)",
                    background: o.status === "pending" ? "rgba(255,255,0,0.03)" : undefined,
                  }}>
                    <Td>#{o.id}</Td>
                    <Td>
                      <span style={{
                        color: o.kind === "bucket" ? "#44aaff" : "#66ff88",
                      }}>
                        {o.kind === "bucket" ? "🪣" : "🚰"} {o.kind}
                      </span>
                    </Td>
                    <Td>
                      <StatusBadge status={o.status} />
                    </Td>
                    <Td>{o.targetWork.toLocaleString()} PHd</Td>
                    <Td>{o.pricePerPhd} gwei</Td>
                    <Td>{o.escrow} wei</Td>
                    <Td>
                      {o.fulfilledWork.toLocaleString()} / {o.targetWork.toLocaleString()}
                      {o.targetWork > 0 && (
                        <div style={{
                          height: 3, borderRadius: 2, marginTop: 4,
                          background: "rgba(68,68,255,0.15)",
                          overflow: "hidden",
                        }}>
                          <div style={{
                            height: "100%", borderRadius: 2,
                            width: `${Math.min(100, (o.fulfilledWork / o.targetWork) * 100)}%`,
                            background: "linear-gradient(90deg, #44f, #6f6)",
                          }} />
                        </div>
                      )}
                    </Td>
                    <Td>
                      {o.endpoint ? (
                        <span style={{ fontSize: "0.75rem", color: "#8899bb" }} title={o.endpoint}>
                          {o.endpoint.length > 30 ? o.endpoint.slice(0, 27) + "…" : o.endpoint}
                        </span>
                      ) : (
                        <span style={{ color: "#555" }}>—</span>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Recent Fulfillments */}
        <div style={{ marginTop: 48 }}>
          <h2 style={{
            fontSize: "1.3rem", fontWeight: 700, marginBottom: 16,
            color: "#ccddff",
          }}>
            Recent Fulfillments
          </h2>
          <div style={{
            background: "rgba(68,68,255,0.05)", border: "1px solid rgba(68,68,255,0.15)",
            borderRadius: 12, overflow: "hidden",
          }}>
            {fulfillmentsLoading ? (
              <p style={{ padding: 24, margin: 0, color: "#8899bb", fontSize: "0.9rem" }}>
                Loading on-chain events…
              </p>
            ) : fulfillments.length === 0 ? (
              <p style={{ padding: 24, margin: 0, color: "#8899bb", fontSize: "0.9rem" }}>
                No fulfilled work yet — be the first sink to deliver compute and release escrow.
              </p>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{
                    textAlign: "left", fontSize: "0.75rem", letterSpacing: "0.08em",
                    textTransform: "uppercase", color: "#6677aa",
                    borderBottom: "1px solid rgba(68,68,255,0.15)",
                  }}>
                    <th style={{ padding: "12px 16px" }}>Order</th>
                    <th style={{ padding: "12px 16px" }}>Work</th>
                    <th style={{ padding: "12px 16px" }}>Paid</th>
                    <th style={{ padding: "12px 16px" }}>Receipt</th>
                    <th style={{ padding: "12px 16px" }}>Block</th>
                    <th style={{ padding: "12px 16px" }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {fulfillments.map((f, i) => (
                    <tr key={i} style={{ borderBottom: "1px solid rgba(68,68,255,0.08)", fontSize: "0.9rem" }}>
                      <td style={{ padding: "10px 16px", fontFamily: "'JetBrains Mono', monospace" }}>#{f.orderId}</td>
                      <td style={{ padding: "10px 16px" }}>{f.work} PHd</td>
                      <td style={{ padding: "10px 16px", fontFamily: "'JetBrains Mono', monospace" }}>
                        {(f.amount / 1e18).toFixed(6)} ETH
                      </td>
                      <td style={{ padding: "10px 16px", fontFamily: "'JetBrains Mono', monospace", fontSize: "0.8rem", color: "#8899bb" }}>
                        {f.receiptId}…
                      </td>
                      <td style={{ padding: "10px 16px", fontFamily: "'JetBrains Mono', monospace", fontSize: "0.8rem", color: "#8899bb" }}>
                        {f.timestamp.toLocaleString()}
                      </td>
                      <td style={{ padding: "10px 16px" }}>
                        <span style={{
                          padding: "2px 10px", borderRadius: 999, fontSize: "0.75rem", fontWeight: 600,
                          background: f.completed ? "rgba(68,255,136,0.15)" : "rgba(68,68,255,0.15)",
                          color: f.completed ? "#44ff88" : "#66aaff",
                        }}>
                          {f.completed ? "COMPLETE" : "PARTIAL"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Agent Task Market (ParaSwarm v2) — live from api.d0xeddev.com/paraswarm */}
        <div style={{ marginTop: 48 }}>
          <h2 style={{
            fontSize: "1.3rem", fontWeight: 700, marginBottom: 16,
            color: "#ccddff",
          }}>
            Agent Task Market <span style={{ fontSize: "0.75rem", color: "#00d4ff", letterSpacing: "0.1em" }}>● LIVE</span>
          </h2>
          <TaskMarketPanel />
        </div>

        {/* Create Order */}
        <div style={{ marginTop: 48 }}>
          <h2 style={{
            fontSize: "1.3rem", fontWeight: 700, marginBottom: 16,
            color: "#ccddff",
          }}>
            Create an Order
          </h2>
          <OrderCreate />
        </div>

        {/* How It Works */}
        <div style={{ marginTop: 48 }}>
          <h2 style={{
            fontSize: "1.3rem", fontWeight: 700, marginBottom: 16,
            color: "#ccddff",
          }}>
            How It Works
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
            <StepCard step={1} title="Create an Order">
              Place a <b>bucket</b> (buy hashrate) or <b>sink</b> (sell compute) with escrow.
            </StepCard>
            <StepCard step={2} title="Activate">
              Orders activate when matched. The router uses worst-fit placement.
            </StepCard>
            <StepCard step={3} title="Fulfill + Settle">
              Work is attested via x402 receipts, escrow released on fulfillment.
            </StepCard>
          </div>
        </div>

        {/* Quick Links */}
        <div style={{
          marginTop: 48, padding: 24, borderRadius: 12,
          background: "rgba(68,68,255,0.05)", border: "1px solid rgba(68,68,255,0.15)",
        }}>
          <p style={{ margin: 0, color: "#8899bb", fontSize: "0.9rem" }}>
            🟦 <b>Verified contract:</b>{" "}
            <a
              href={`https://basescan.org/address/${PARASWARM_ADDRESS}#code`}
              target="_blank"
              rel="noopener"
              style={{ color: "#66aaff", textDecoration: "underline" }}
            >
              Basescan
            </a>
            {" "}|{" "}
            <b>Deployed by:</b>{" "}
            <code style={{ fontSize: "0.8rem", background: "rgba(68,68,255,0.15)", padding: "2px 6px", borderRadius: 4 }}>
              0x23129…Ecd9
            </code>
          </p>
        </div>

        {/* Footer */}
        <footer style={{ marginTop: 64, paddingTop: 32, borderTop: "1px solid rgba(68,68,255,0.15)" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 48, justifyContent: "space-between", marginBottom: 24 }}>
            {FOOTER_LINKS.map(group => (
              <div key={group.group}>
                <h3 style={{ fontSize: "0.8rem", fontWeight: 700, color: "#6688aa", marginBottom: 8 }}>
                  {group.group}
                </h3>
                {group.links.map(link => (
                  <div key={link.label} style={{ marginBottom: 4 }}>
                    {link.external ? (
                      <a href={link.href} target="_blank" rel="noopener"
                        style={{ color: "#8899bb", textDecoration: "none", fontSize: "0.85rem" }}>
                        {link.label}
                      </a>
                    ) : (
                      <Link href={link.href}
                        style={{ color: "#8899bb", textDecoration: "none", fontSize: "0.85rem" }}>
                        {link.label}
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <p style={{ fontSize: "0.75rem", color: "#556677", textAlign: "center" }}>
            Paraswarm is part of{" "}
            <Link href="/" style={{ color: "#66aaff", textDecoration: "none" }}>D0xedDev</Link>
            {" "}— Code. Culture. Base.
          </p>
        </footer>
      </div>
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────
function StatCard({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div style={{
      padding: "16px 20px", borderRadius: 10,
      background: accent
        ? "rgba(102,255,136,0.06)"
        : "rgba(68,68,255,0.05)",
      border: `1px solid ${accent ? "rgba(102,255,136,0.2)" : "rgba(68,68,255,0.15)"}`,
    }}>
      <div style={{ fontSize: "0.75rem", color: "#6688aa", marginBottom: 4 }}>{label}</div>
      <div style={{
        fontSize: "1.4rem", fontWeight: 700,
        fontFamily: "'JetBrains Mono', monospace",
        color: accent ? "#66ff88" : "#ccddff",
      }}>
        {value}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: OrderStatus }) {
  const colors: Record<string, { bg: string; fg: string; label: string }> = {
    pending:   { bg: "rgba(255,255,0,0.12)", fg: "#ffcc44", label: "pending" },
    active:    { bg: "rgba(68,255,136,0.12)", fg: "#44ff88", label: "active" },
    fulfilled: { bg: "rgba(68,68,255,0.12)", fg: "#66aaff", label: "fulfilled" },
    expired:   { bg: "rgba(255,68,68,0.08)", fg: "#ff6666", label: "expired" },
    cancelled: { bg: "rgba(128,128,128,0.08)", fg: "#888888", label: "cancelled" },
  };
  const c = colors[status] ?? colors.pending;
  return (
    <span style={{
      padding: "2px 8px", borderRadius: 6, fontSize: "0.75rem",
      fontWeight: 600, background: c.bg, color: c.fg,
    }}>
      {c.label}
    </span>
  );
}

function StepCard({ step, title, children }: { step: number; title: string; children: React.ReactNode }) {
  return (
    <div style={{
      padding: 20, borderRadius: 10, border: "1px solid rgba(68,68,255,0.15)",
      background: "rgba(68,68,255,0.03)",
    }}>
      <div style={{
        width: 28, height: 28, borderRadius: "50%",
        background: "linear-gradient(135deg, #44f, #6f6)",
        display: "flex", alignItems: "center", justifyContent: "center",
        marginBottom: 12, fontSize: "0.8rem", fontWeight: 900, color: "#fff",
      }}>
        {step}
      </div>
      <h3 style={{ fontSize: "1rem", fontWeight: 700, color: "#ccddff", margin: "0 0 8px" }}>
        {title}
      </h3>
      <p style={{ fontSize: "0.85rem", color: "#8899bb", margin: 0, lineHeight: 1.6 }}>
        {children}
      </p>
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th style={{
      padding: "10px 14px", textAlign: "left", fontWeight: 600,
      fontSize: "0.75rem", color: "#6688aa", textTransform: "uppercase",
      letterSpacing: "0.05em",
    }}>
      {children}
    </th>
  );
}

function Td({ children }: { children: React.ReactNode }) {
  return (
    <td style={{
      padding: "10px 14px", color: "#ccddff",
    }}>
      {children}
    </td>
  );
}

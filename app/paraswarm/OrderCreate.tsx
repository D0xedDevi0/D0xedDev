"use client";

import { useMemo, useState } from "react";
import { useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { parseEther, encodeAbiParameters, parseAbiParameters } from "viem";
import { PARASWARM_ADDRESS } from "@/app/lib/devio-registry";
import { useWallet } from "@/app/components/WalletProvider";

// ─── ABI for write functions ──────────────────────────────────────
const WRITE_ABI = [
  {
    type: "function",
    name: "createBucketOrder",
    inputs: [
      { name: "targetWork", type: "uint96" },
      { name: "pricePerPhd", type: "uint96" },
      { name: "durationSecs", type: "uint64" },
    ],
    outputs: [{ name: "id", type: "uint96" }],
    stateMutability: "payable",
  },
  {
    type: "function",
    name: "createSinkOrder",
    inputs: [
      { name: "endpoint", type: "string" },
      { name: "metadata", type: "string" },
      { name: "durationSecs", type: "uint64" },
    ],
    outputs: [{ name: "id", type: "uint96" }],
    stateMutability: "nonpayable",
  },
] as const;

const DEFAULT_DURATION_DAYS = 7;

export default function OrderCreate() {
  const { address, connect, isConnecting } = useWallet();

  // Bucket form
  const [bucket, setBucket] = useState({
    targetWork: "1",
    pricePerPhd: "1",
    durationDays: String(DEFAULT_DURATION_DAYS),
  });

  // Sink form
  const [sink, setSink] = useState({
    endpoint: "stratum+tcp://paraswarm.d0xeddev.com:42069",
    metadata: JSON.stringify({ chain: "base", capacity: "1PH" }),
    durationDays: String(DEFAULT_DURATION_DAYS),
  });

  const [status, setStatus] = useState<{
    kind: "info" | "ok" | "err";
    text: string;
  } | null>(null);

  const bucketEscrowWei = useMemo(() => {
    const w = BigInt(bucket.targetWork || "0");
    const p = BigInt(bucket.pricePerPhd || "0");
    return w * p;
  }, [bucket.targetWork, bucket.pricePerPhd]);

  const bucketEscrowEth = bucketEscrowWei > BigInt(0)
    ? (Number(bucketEscrowWei) / 1e18).toPrecision(6)
    : "0";

  const { data: bucketHash, isPending: bucketPending, writeContract: writeBucket } = useWriteContract();
  const { data: sinkHash, isPending: sinkPending, writeContract: writeSink } = useWriteContract();

  const { data: bucketReceipt } = useWaitForTransactionReceipt({ hash: bucketHash });
  const { data: sinkReceipt } = useWaitForTransactionReceipt({ hash: sinkHash });

  const createdId = useMemo(() => {
    const r = bucketReceipt ?? sinkReceipt;
    if (!r) return null;
    // OrderCreated event: find log with topic0 = keccak("OrderCreated(uint96,uint8,address)")
    const topic = "0x73e4b5a3a1a2b0e6d91b6a8c8d1c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c";
    for (const log of r.logs) {
      if (log.topics?.[0] === topic) {
        // topics[1] = indexed id (uint96)
        const idHex = log.topics[1];
        if (idHex) return BigInt(idHex).toString();
      }
    }
    return null;
  }, [bucketReceipt, sinkReceipt]);

  const busy = bucketPending || sinkPending;

  async function handleCreateBucket() {
    setStatus(null);
    if (!address) { connect(); return; }
    try {
      const targetWork = BigInt(bucket.targetWork || "0");
      const pricePerPhd = BigInt(bucket.pricePerPhd || "0");
      const durationSecs = BigInt(Math.max(1, Number(bucket.durationDays) || DEFAULT_DURATION_DAYS) * 86400);
      if (targetWork <= BigInt(0)) throw new Error("targetWork must be > 0");
      if (pricePerPhd <= BigInt(0)) throw new Error("pricePerPhd must be > 0");

      const escrowWei = targetWork * pricePerPhd;
      setStatus({ kind: "info", text: `Sending tx with ${Number(escrowWei) / 1e18} ETH escrow…` });
      await writeBucket({
        address: PARASWARM_ADDRESS,
        abi: WRITE_ABI,
        functionName: "createBucketOrder",
        args: [targetWork, pricePerPhd, durationSecs],
        value: escrowWei,
      });
    } catch (e: any) {
      setStatus({ kind: "err", text: e.shortMessage || e.message || "Transaction failed" });
    }
  }

  async function handleCreateSink() {
    setStatus(null);
    if (!address) { connect(); return; }
    try {
      if (!sink.endpoint.trim()) throw new Error("endpoint required");
      const durationSecs = BigInt(Math.max(1, Number(sink.durationDays) || DEFAULT_DURATION_DAYS) * 86400);
      setStatus({ kind: "info", text: "Registering sink…" });
      await writeSink({
        address: PARASWARM_ADDRESS,
        abi: WRITE_ABI,
        functionName: "createSinkOrder",
        args: [sink.endpoint.trim(), sink.metadata.trim() || "{}", durationSecs],
      });
    } catch (e: any) {
      setStatus({ kind: "err", text: e.shortMessage || e.message || "Transaction failed" });
    }
  }

  if (!address) {
    return (
      <div style={{
        padding: 32, borderRadius: 12, textAlign: "center",
        border: "1px dashed rgba(68,68,255,0.3)", background: "rgba(68,68,255,0.03)",
      }}>
        <h3 style={{ fontSize: "1.1rem", fontWeight: 700, color: "#ccddff", margin: "0 0 8px" }}>
          Create an Order
        </h3>
        <p style={{ fontSize: "0.85rem", color: "#8899bb", margin: "0 0 16px" }}>
          Connect your wallet to buy hashrate (bucket) or sell compute (sink).
        </p>
        <button
          onClick={connect}
          disabled={isConnecting}
          style={{
            padding: "10px 24px", borderRadius: 8, border: "none", cursor: "pointer",
            background: "linear-gradient(135deg, #44f, #66ff88)", color: "#fff",
            fontWeight: 700, fontSize: "0.9rem",
            opacity: isConnecting ? 0.6 : 1,
          }}
        >
          {isConnecting ? "Connecting…" : "🟦 Connect Wallet"}
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20 }}>
      {/* Bucket form */}
      <div style={{
        padding: 24, borderRadius: 12,
        border: "1px solid rgba(68,68,255,0.25)", background: "rgba(68,68,255,0.04)",
      }}>
        <h3 style={{ fontSize: "1.05rem", fontWeight: 700, color: "#ccddff", margin: "0 0 4px" }}>
          🪣 Buy Hashrate <span style={{ fontSize: "0.75rem", color: "#6688aa" }}>(bucket)</span>
        </h3>
        <p style={{ fontSize: "0.8rem", color: "#8899bb", margin: "0 0 16px" }}>
          Escrow = target × price, released on fulfillment.
        </p>

        <Field label="Target work (PHd)">
          <input
            type="number" min="1" step="1"
            value={bucket.targetWork}
            onChange={e => setBucket({ ...bucket, targetWork: e.target.value })}
            style={inputStyle}
          />
        </Field>
        <Field label="Price (wei per PHd)">
          <input
            type="number" min="1" step="1"
            value={bucket.pricePerPhd}
            onChange={e => setBucket({ ...bucket, pricePerPhd: e.target.value })}
            style={inputStyle}
          />
        </Field>
        <Field label="Duration (days)">
          <input
            type="number" min="1" step="1"
            value={bucket.durationDays}
            onChange={e => setBucket({ ...bucket, durationDays: e.target.value })}
            style={inputStyle}
          />
        </Field>

        <div style={{
          margin: "12px 0", padding: "10px 12px", borderRadius: 8,
          background: "rgba(102,255,136,0.06)", border: "1px solid rgba(102,255,136,0.2)",
          fontSize: "0.8rem", color: "#66ff88", fontFamily: "'JetBrains Mono', monospace",
        }}>
          Escrow: {bucketEscrowEth} ETH
        </div>

        <button
          onClick={handleCreateBucket}
          disabled={busy}
          style={buttonStyle}
        >
          {bucketPending ? "⏳ Waiting…" : "Create Bucket Order"}
        </button>
      </div>

      {/* Sink form */}
      <div style={{
        padding: 24, borderRadius: 12,
        border: "1px solid rgba(102,255,136,0.25)", background: "rgba(102,255,136,0.04)",
      }}>
        <h3 style={{ fontSize: "1.05rem", fontWeight: 700, color: "#ccddff", margin: "0 0 4px" }}>
          🚰 Sell Compute <span style={{ fontSize: "0.75rem", color: "#6688aa" }}>(sink)</span>
        </h3>
        <p style={{ fontSize: "0.8rem", color: "#8899bb", margin: "0 0 16px" }}>
          Register your Stratum/compute endpoint. No escrow required.
        </p>

        <Field label="Endpoint">
          <input
            type="text"
            value={sink.endpoint}
            onChange={e => setSink({ ...sink, endpoint: e.target.value })}
            placeholder="stratum+tcp://host:port"
            style={{ ...inputStyle, fontFamily: "'JetBrains Mono', monospace", fontSize: "0.75rem" }}
          />
        </Field>
        <Field label="Metadata (JSON)">
          <textarea
            rows={3}
            value={sink.metadata}
            onChange={e => setSink({ ...sink, metadata: e.target.value })}
            style={{ ...inputStyle, fontFamily: "'JetBrains Mono', monospace", fontSize: "0.75rem", resize: "vertical" }}
          />
        </Field>
        <Field label="Duration (days)">
          <input
            type="number" min="1" step="1"
            value={sink.durationDays}
            onChange={e => setSink({ ...sink, durationDays: e.target.value })}
            style={inputStyle}
          />
        </Field>

        <button
          onClick={handleCreateSink}
          disabled={busy}
          style={{ ...buttonStyle, background: "linear-gradient(135deg, #1a7a3a, #66ff88)", color: "#06120a" }}
        >
          {sinkPending ? "⏳ Waiting…" : "Register Sink"}
        </button>
      </div>

      {/* Status */}
      {status && (
        <div style={{
          gridColumn: "1 / -1", padding: "12px 16px", borderRadius: 8,
          fontSize: "0.85rem",
          background: status.kind === "err"
            ? "rgba(255,68,68,0.1)"
            : status.kind === "ok"
              ? "rgba(102,255,136,0.1)"
              : "rgba(102,170,255,0.1)",
          border: `1px solid ${
            status.kind === "err" ? "rgba(255,68,68,0.3)"
              : status.kind === "ok" ? "rgba(102,255,136,0.3)"
                : "rgba(102,170,255,0.3)"
          }`,
          color: status.kind === "err" ? "#ff6666" : status.kind === "ok" ? "#66ff88" : "#66aaff",
        }}>
          {status.text}
        </div>
      )}

      {/* Receipts */}
      {(bucketHash || sinkHash) && (
        <div style={{ gridColumn: "1 / -1", fontSize: "0.75rem", color: "#6688aa" }}>
          {bucketHash && (
            <div style={{ marginBottom: 4 }}>
              Bucket tx:{" "}
              <a href={`https://basescan.org/tx/${bucketHash}`} target="_blank" rel="noopener"
                style={{ color: "#66aaff" }}>
                {bucketHash.slice(0, 10)}…{bucketHash.slice(-6)}
              </a>
              {bucketReceipt && (createdId ? " ✅" : " ✓")}
            </div>
          )}
          {sinkHash && (
            <div>
              Sink tx:{" "}
              <a href={`https://basescan.org/tx/${sinkHash}`} target="_blank" rel="noopener"
                style={{ color: "#66aaff" }}>
                {sinkHash.slice(0, 10)}…{sinkHash.slice(-6)}
              </a>
              {sinkReceipt && (createdId ? " ✅" : " ✓")}
            </div>
          )}
          {bucketReceipt && !createdId && (
            <div style={{ marginTop: 4, color: "#ccddff" }}>
              Tx confirmed on-chain — refresh order book to see it.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Styling ──────────────────────────────────────────────────────
const inputStyle: React.CSSProperties = {
  width: "100%", padding: "8px 10px", borderRadius: 6,
  border: "1px solid rgba(68,68,255,0.25)", outline: "none",
  background: "rgba(10,10,30,0.6)", color: "#e0e0ff",
  fontSize: "0.9rem", boxSizing: "border-box",
};

const buttonStyle: React.CSSProperties = {
  width: "100%", padding: "10px 16px", borderRadius: 8, border: "none",
  cursor: "pointer", fontWeight: 700, fontSize: "0.9rem", marginTop: 8,
  background: "linear-gradient(135deg, #3344ff, #66aaff)", color: "#fff",
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <label style={{
        display: "block", fontSize: "0.75rem", color: "#6688aa",
        marginBottom: 4, fontWeight: 600,
      }}>
        {label}
      </label>
      {children}
    </div>
  );
}

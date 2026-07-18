"use client";

import { useEffect, useState } from "react";

interface ListEntry {
  id: string;
  type: "x-handle" | "wallet" | "token";
  value: string;
  displayName: string;
  reason: string;
  evidence: string;
  addedBy: string;
  addedAt: string;
}

interface ScanResult {
  verdict: "NOT_SO_BASED" | "SUSPICIOUS" | "WATCH" | "CLEAN" | "INSUFFICIENT_DATA";
  conclusive: boolean;
  score: number;
  flags: string[];
  evidence: string[];
  matches: { id: string; type: string; displayName: string; reason: string; verified: boolean }[];
  queried: { walletAddress: string | null; tokenAddress: string | null; xHandle: string | null };
}

const VERDICT_STYLES: Record<string, string> = {
  NOT_SO_BASED: "border-rose-400/40 bg-rose-400/10 text-rose-200",
  SUSPICIOUS: "border-amber-300/40 bg-amber-300/10 text-amber-100",
  WATCH: "border-yellow-300/40 bg-yellow-300/10 text-yellow-100",
  CLEAN: "border-emerald-400/35 bg-emerald-400/10 text-emerald-200",
  INSUFFICIENT_DATA: "border-slate-400/30 bg-slate-400/10 text-slate-200",
};

export default function NotSoBasedPage() {
  const [entries, setEntries] = useState<ListEntry[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  // Submission UI state
  const [mode, setMode] = useState<null | "appeal" | "report">(null);
  const [submitState, setSubmitState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [submitMsg, setSubmitMsg] = useState<string>("");

  // Appeal form
  const [aTarget, setATarget] = useState("");
  const [aContact, setAContact] = useState("");
  const [aMessage, setAMessage] = useState("");

  // Report form
  const [rType, setRType] = useState<"x-handle" | "wallet" | "token">("x-handle");
  const [rTarget, setRTarget] = useState("");
  const [rReason, setRReason] = useState("");
  const [rEvidence, setREvidence] = useState("");

  useEffect(() => {
    fetch("/api/nukem-list")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.status === "success") setEntries(data.data.entries || []);
        else setListError("Could not load the list.");
      })
      .catch(() => setListError("Could not reach the D0xed Scan API."))
      .finally(() => setListLoading(false));
  }, []);

  async function runScan() {
    const q = query.trim();
    if (!q) return;
    setScanning(true);
    setScanError(null);
    let param = "";
    if (q.startsWith("0x")) param = `wallet=${encodeURIComponent(q)}`;
    else if (q.startsWith("@")) param = `handle=${encodeURIComponent(q.replace(/^@/, ""))}`;
    else param = `token=${encodeURIComponent(q)}`;
    try {
      const res = await fetch(`/api/nukem-scan?${param}`);
      const data = await res.json();
      if (data?.status === "success") setScan(data.data);
      else setScanError(data?.message || "Scan failed.");
    } catch {
      setScanError("Could not reach the D0xed Scan API.");
    } finally {
      setScanning(false);
    }
  }

  async function submitAppeal(e: React.FormEvent) {
    e.preventDefault();
    if (!aTarget.trim()) return;
    setSubmitState("sending");
    setSubmitMsg("");
    try {
      const res = await fetch("/api/nukem-appeal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetValue: aTarget.trim(),
          contact: aContact.trim(),
          message: aMessage.trim(),
        }),
      });
      const data = await res.json();
      if (data?.status === "success") {
        setSubmitState("done");
        setSubmitMsg(data.message);
        setATarget(""); setAContact(""); setAMessage("");
      } else {
        setSubmitState("error");
        setSubmitMsg(data?.message || "Appeal failed.");
      }
    } catch {
      setSubmitState("error");
      setSubmitMsg("Could not reach the D0xed Scan API.");
    }
  }

  async function submitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!rTarget.trim() || !rReason.trim()) return;
    setSubmitState("sending");
    setSubmitMsg("");
    try {
      const res = await fetch("/api/nukem-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType: rType,
          targetValue: rTarget.trim(),
          reason: rReason.trim(),
          evidence: rEvidence.trim(),
        }),
      });
      const data = await res.json();
      if (data?.status === "success") {
        setSubmitState("done");
        setSubmitMsg(data.message);
        setRTarget(""); setRReason(""); setREvidence("");
      } else {
        setSubmitState("error");
        setSubmitMsg(data?.message || "Report failed.");
      }
    } catch {
      setSubmitState("error");
      setSubmitMsg("Could not reach the D0xed Scan API.");
    }
  }

  return (
    <main className="min-h-screen bg-[#050505] px-5 py-16 text-white">
      <div className="mx-auto max-w-5xl">
        {/* Header */}
        <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
          <a href="/" className="text-sm text-cyan-300 hover:text-cyan-200 no-underline">
            ← D0xedDev
          </a>
          <span className="rounded-full border border-rose-400/35 bg-rose-400/10 px-3 py-1 text-xs font-bold tracking-widest text-rose-200">
            NOT SO BASED
          </span>
        </div>

        <section className="overflow-hidden rounded-[2rem] border border-rose-400/20 bg-gradient-to-br from-rose-500/10 via-[#050505] to-cyan-500/10 p-7 shadow-2xl shadow-rose-950/30 md:p-12">
          <p className="mb-3 text-sm font-black tracking-[0.3em] text-rose-300">
            D0XED SCAN · NUKEM TECH
          </p>
          <h1 className="text-5xl font-black tracking-tight md:text-6xl">
            Not So Based <span className="text-rose-300">List</span>
          </h1>
          <p className="mt-5 max-w-3xl text-lg leading-relaxed text-slate-300">
            Real-time risk screening for token launches, contracts, and code-collab
            invites — powered by NUKEM. We flag repeat launchers, fee-milkers, and
            impersonators before they touch your project.
          </p>

          {/* Scan box */}
          <div className="mt-8 rounded-2xl border border-white/10 bg-black/30 p-5">
            <label className="text-xs font-bold uppercase tracking-widest text-slate-400">
              Scan a wallet · token · or @handle
            </label>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && runScan()}
                placeholder="0x… / @handle / token address"
                className="flex-1 rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none focus:border-cyan-300/50"
              />
              <button
                onClick={runScan}
                disabled={scanning || !query.trim()}
                className="rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-6 py-3 font-bold text-cyan-100 transition hover:bg-cyan-300/20 disabled:opacity-40"
              >
                {scanning ? "SCANNING…" : "RUN SCAN"}
              </button>
            </div>

            {scanError && <p className="mt-3 text-sm text-rose-300">{scanError}</p>}

            {scan && (
              <div className="mt-5 space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-bold ${
                      VERDICT_STYLES[scan.verdict] || VERDICT_STYLES.INSUFFICIENT_DATA
                    }`}
                  >
                    {scan.verdict}
                  </span>
                  <span className="text-sm text-slate-400">Risk score {scan.score}/100</span>
                  {scan.conclusive && (
                    <span className="rounded-full border border-emerald-400/35 bg-emerald-400/10 px-3 py-1 text-xs font-bold text-emerald-200">
                      ADMIN-VERIFIED
                    </span>
                  )}
                </div>
                {scan.queried && (
                  <p className="font-mono text-xs text-slate-500">
                    {scan.queried.walletAddress || scan.queried.tokenAddress || scan.queried.xHandle}
                  </p>
                )}
                {scan.evidence.length > 0 && (
                  <ul className="space-y-2 text-sm text-slate-300">
                    {scan.evidence.map((e, i) => (
                      <li key={i} className="border-l-2 border-white/10 pl-3">
                        {e}
                      </li>
                    ))}
                  </ul>
                )}
                {scan.conclusive && (
                  <button
                    onClick={() => { setMode("appeal"); setSubmitState("idle"); setSubmitMsg(""); setATarget(scan.queried?.xHandle || scan.queried?.walletAddress || scan.queried?.tokenAddress || ""); }}
                    className="text-sm font-bold text-rose-200 underline-offset-4 hover:underline"
                  >
                    Think this is wrong? File an appeal →
                  </button>
                )}
              </div>
            )}
          </div>

          <p className="mt-5 text-xs text-slate-500">
            Scans are evidence-based signals, not legal verdicts. Listed actors may appeal,
            and anyone can report new Not So Based actors via the forms below. Methodology:
            list membership + on-chain deployer-farm detection + impersonation heuristics,
            with graceful fallback when external data is unavailable.
          </p>
        </section>

        {/* Submission toggles */}
        <section className="mt-8 grid gap-4 sm:grid-cols-2">
          <button
            onClick={() => { setMode(mode === "appeal" ? null : "appeal"); setSubmitState("idle"); setSubmitMsg(""); }}
            className={`rounded-2xl border p-5 text-left transition ${
              mode === "appeal"
                ? "border-cyan-300/40 bg-cyan-300/10"
                : "border-white/10 bg-white/[0.03] hover:border-white/20"
            }`}
          >
            <h3 className="font-black text-cyan-200">🟦 File an Appeal</h3>
            <p className="mt-1 text-sm text-slate-400">
              Listed and think it’s wrong? Contest it. A human from the D0xedDev admin lane reviews every appeal.
            </p>
          </button>
          <button
            onClick={() => { setMode(mode === "report" ? null : "report"); setSubmitState("idle"); setSubmitMsg(""); }}
            className={`rounded-2xl border p-5 text-left transition ${
              mode === "report"
                ? "border-rose-400/40 bg-rose-400/10"
                : "border-white/10 bg-white/[0.03] hover:border-white/20"
            }`}
          >
            <h3 className="font-black text-rose-200">🚩 Report an Actor</h3>
            <p className="mt-1 text-sm text-slate-400">
              Saw a repeat launcher, fee-milker, or impersonator? Drop the intel — community reports feed moderator review.
            </p>
          </button>
        </section>

        {/* Appeal form */}
        {mode === "appeal" && (
          <section className="mt-4 rounded-2xl border border-cyan-300/25 bg-black/30 p-6">
            <h3 className="text-lg font-black text-cyan-200">Appeal a listing</h3>
            <form onSubmit={submitAppeal} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-bold uppercase tracking-widest text-slate-400">Your @handle / wallet / token</label>
                <input value={aTarget} onChange={(e) => setATarget(e.target.value)} placeholder="0x… / @handle / token" required
                  className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none focus:border-cyan-300/50" />
              </div>
              <div>
                <label className="text-xs font-bold uppercase tracking-widest text-slate-400">Contact (so we can reach you) — optional</label>
                <input value={aContact} onChange={(e) => setAContact(e.target.value)} placeholder="X handle / email" 
                  className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none focus:border-cyan-300/50" />
              </div>
              <div>
                <label className="text-xs font-bold uppercase tracking-widest text-slate-400">Your rebuttal</label>
                <textarea value={aMessage} onChange={(e) => setAMessage(e.target.value)} rows={4} placeholder="Explain why the listing is incorrect or should be reconsidered…"
                  className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none focus:border-cyan-300/50" />
              </div>
              <button type="submit" disabled={submitState === "sending" || !aTarget.trim()}
                className="rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-6 py-3 font-bold text-cyan-100 transition hover:bg-cyan-300/20 disabled:opacity-40">
                {submitState === "sending" ? "SENDING…" : "SUBMIT APPEAL"}
              </button>
            </form>
          </section>
        )}

        {/* Report form */}
        {mode === "report" && (
          <section className="mt-4 rounded-2xl border border-rose-400/25 bg-black/30 p-6">
            <h3 className="text-lg font-black text-rose-200">Report a Not So Based actor</h3>
            <form onSubmit={submitReport} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-bold uppercase tracking-widest text-slate-400">Type</label>
                <select value={rType} onChange={(e) => setRType(e.target.value as "x-handle" | "wallet" | "token")}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none focus:border-rose-300/50">
                  <option value="x-handle">X handle</option>
                  <option value="wallet">Wallet</option>
                  <option value="token">Token</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold uppercase tracking-widest text-slate-400">Target (@handle / wallet / token)</label>
                <input value={rTarget} onChange={(e) => setRTarget(e.target.value)} placeholder="0x… / @handle" required
                  className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none focus:border-rose-300/50" />
              </div>
              <div>
                <label className="text-xs font-bold uppercase tracking-widest text-slate-400">Why are they Not So Based?</label>
                <textarea value={rReason} onChange={(e) => setRReason(e.target.value)} rows={3} placeholder="Describe the behavior (repeat launches, fee-milking, impersonation…)" required
                  className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none focus:border-rose-300/50" />
              </div>
              <div>
                <label className="text-xs font-bold uppercase tracking-widest text-slate-400">Evidence — optional</label>
                <textarea value={rEvidence} onChange={(e) => setREvidence(e.target.value)} rows={3} placeholder="Links, tx hashes, screenshots…"
                  className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none focus:border-rose-300/50" />
              </div>
              <button type="submit" disabled={submitState === "sending" || !rTarget.trim() || !rReason.trim()}
                className="rounded-xl border border-rose-300/30 bg-rose-300/10 px-6 py-3 font-bold text-rose-100 transition hover:bg-rose-300/20 disabled:opacity-40">
                {submitState === "sending" ? "SENDING…" : "SUBMIT REPORT"}
              </button>
            </form>
          </section>
        )}

        {submitState === "done" && (
          <p className="mt-4 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200">
            ✅ {submitMsg}
          </p>
        )}
        {submitState === "error" && (
          <p className="mt-4 rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
            ❌ {submitMsg}
          </p>
        )}

        {/* List */}
        <section className="mt-10">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-2xl font-black">Confirmed Not So Based</h2>
            <span className="text-sm text-slate-500">
              {listLoading ? "loading…" : `${entries.length} listed`}
            </span>
          </div>

          {listError && <p className="text-sm text-rose-300">{listError}</p>}

          {!listLoading && entries.length === 0 && !listError && (
            <p className="text-sm text-slate-500">No confirmed entries yet.</p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {entries.map((e) => (
              <article
                key={e.id}
                className="rounded-2xl border border-white/10 bg-white/[0.035] p-5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-rose-200">{e.displayName}</h3>
                  <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] uppercase tracking-widest text-slate-400">
                    {e.type}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{e.reason}</p>
                {e.evidence && (
                  <p className="mt-2 text-xs text-slate-500">{e.evidence}</p>
                )}
                <p className="mt-3 text-[10px] uppercase tracking-widest text-slate-600">
                  added by {e.addedBy} · {new Date(e.addedAt).toISOString().slice(0, 10)}
                </p>
              </article>
            ))}
          </div>
        </section>

        <p className="mt-10 text-center text-xs text-slate-600">
          D0xed Scan · Built on NUKEM · Appeals & reports reviewed by the D0xedDev admin lane
        </p>
      </div>
    </main>
  );
}

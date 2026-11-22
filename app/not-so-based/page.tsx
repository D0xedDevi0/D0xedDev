"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

interface ListEntry {
  id: string;
  type: "x-handle" | "wallet" | "token";
  displayName: string;
  reason: string;
  evidence: string;
  addedAt: string;
}

type ListState = { kind: "loading" } | { kind: "unavailable" } | { kind: "ready"; entries: ListEntry[] };

function isEntry(value: unknown): value is ListEntry {
  if (!value || typeof value !== "object") return false;
  const e = value as Record<string, unknown>;
  return (e.type === "x-handle" || e.type === "wallet" || e.type === "token") &&
    [e.id, e.displayName, e.reason, e.evidence].every(field => typeof field === "string") &&
    typeof e.addedAt === "string" && Number.isFinite(Date.parse(e.addedAt));
}

export default function NotSoBasedPage() {
  const [list, setList] = useState<ListState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch("/api/nukem-list", { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) });
        if (!res.ok) throw new Error("List unavailable");
        const result = await res.json();
        const entries: unknown = result?.data?.entries;
        if (result?.status !== "success" || !Array.isArray(entries) || result.data.count !== entries.length || !entries.every(isEntry)) {
          throw new Error("Invalid list response");
        }
        if (!controller.signal.aborted) setList({ kind: "ready", entries });
      } catch {
        if (!controller.signal.aborted) setList({ kind: "unavailable" });
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  return (
    <main className="min-h-screen bg-[#030b1b] px-4 py-12 text-white sm:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <Link href="/" className="text-sm text-cyan-200 hover:underline">← D0xedDev</Link>
        <header className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-widest text-cyan-300">D0xedDev / Public list</p>
          <h1 className="text-4xl font-black tracking-tight sm:text-6xl">Not So Based</h1>
          <p className="max-w-2xl text-slate-300">Read published entries and the reasons given for listing them. An entity not appearing here has not been cleared or verified as safe.</p>
        </header>
        <section aria-labelledby="entries-title" className="space-y-4 rounded-3xl border border-cyan-300/20 bg-white/[0.04] p-5 sm:p-8">
          <h2 id="entries-title" className="text-2xl font-bold">Verified list</h2>
          <p role="status" className="text-sm text-slate-300">
            {list.kind === "loading" ? "Loading the verified list…" : list.kind === "unavailable" ? "The verified list is temporarily unavailable. No result can be inferred." : list.entries.length === 0 ? "No verified entries are published." : `${list.entries.length} listed`}
          </p>
          {list.kind === "unavailable" && <button type="button" className="rounded-xl border border-cyan-300/40 px-4 py-3 text-sm font-semibold text-cyan-100 hover:bg-cyan-300/10" onClick={() => { setList({ kind: "loading" }); setAttempt(n => n + 1); }}>Retry list</button>}
          {list.kind === "ready" && list.entries.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              {list.entries.map(e => (
                <article key={e.id} className="min-w-0 space-y-2 rounded-2xl border border-white/10 bg-slate-950/50 p-5 [overflow-wrap:anywhere]">
                  <p className="text-xs font-semibold uppercase tracking-widest text-cyan-200">{e.type}</p>
                  <h3 className="text-lg font-bold text-white">{e.displayName}</h3>
                  <p className="text-sm text-slate-200">{e.reason}</p>
                  {e.evidence && <p className="text-sm text-slate-300">{e.evidence}</p>}
                  <p className="text-xs text-slate-400">Listed {new Date(e.addedAt).toISOString().slice(0, 10)}</p>
                </article>
              ))}
            </div>
          )}
        </section>
        <p className="text-sm text-slate-300">This page is read-only. Automated scans and report or appeal submissions aren’t available here.</p>
      </div>
    </main>
  );
}

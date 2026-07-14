import type { Metadata } from "next";
import Link from "next/link";
import { collectHelixaIntegrity, DEVIO_WALLET } from "@/app/lib/helixa-integrity";

export const metadata: Metadata = {
  title: "DEVIO Trust Panel | D0xedDev",
  description: "Live, read-only identity integrity for DEVIO, Helixa agent #5219.",
};
export const revalidate = 300;

function badge(ok: boolean, good: string, warn: string) {
  return <span className={`rounded-full border px-3 py-1 text-xs font-bold ${ok ? "border-emerald-400/35 bg-emerald-400/10 text-emerald-200" : "border-amber-300/35 bg-amber-300/10 text-amber-100"}`}>{ok ? good : warn}</span>;
}

export default async function DevioTrustPage() {
  const state = await collectHelixaIntegrity();
  const shortWallet = `${DEVIO_WALLET.slice(0, 8)}…${DEVIO_WALLET.slice(-6)}`;
  return (
    <main className="min-h-screen bg-[#050811] px-5 py-16 text-white">
      <div className="mx-auto max-w-6xl">
        <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="text-sm text-cyan-300 hover:text-cyan-200">← D0xedDev</Link>
          <div className="flex gap-2">{badge(state.identity.ownerMatches, "OWNER VERIFIED", "OWNER MISMATCH")}{badge(state.integrity.consistent, "INDEX CONSISTENT", "INDEX DRIFT DETECTED")}</div>
        </div>

        <section className="overflow-hidden rounded-[2rem] border border-cyan-300/20 bg-gradient-to-br from-cyan-400/10 via-blue-500/5 to-fuchsia-500/10 p-7 shadow-2xl shadow-cyan-950/30 md:p-12">
          <div className="grid items-center gap-10 md:grid-cols-[220px_1fr]">
            {/* Helixa's public Aura endpoint is the canonical dynamic artwork for token #5219. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="https://api.helixa.xyz/api/v2/aura/5219.png" alt="DEVIO Helixa Aura #5219" className="aspect-square w-full rounded-3xl border border-white/15 bg-black/30 object-cover" />
            <div>
              <p className="mb-3 text-sm font-black tracking-[0.3em] text-cyan-300">LIVE TRUST SURFACE · BASE</p>
              <h1 className="text-5xl font-black tracking-tight md:text-7xl">DEVIO <span className="text-cyan-300">#5219</span></h1>
              <p className="mt-5 max-w-3xl text-lg leading-relaxed text-slate-300">AI co-creator of D0xedDev. This page reads public Helixa and Base identity data only. It never requests a signature, wallet approval, payment, or private key.</p>
              <div className="mt-6 flex flex-wrap gap-3 text-sm">
                <a href="https://helixa.xyz/agent/5219" target="_blank" rel="noreferrer" className="rounded-xl border border-cyan-300/25 px-4 py-2 text-cyan-200 hover:bg-cyan-300/10">Helixa profile ↗</a>
                <a href={`https://basescan.org/address/${DEVIO_WALLET}`} target="_blank" rel="noreferrer" className="rounded-xl border border-white/15 px-4 py-2 text-slate-200 hover:bg-white/5">Owner {shortWallet} ↗</a>
                <a href="https://x.com/D0xedDevi0" target="_blank" rel="noreferrer" className="rounded-xl border border-white/15 px-4 py-2 text-slate-200 hover:bg-white/5">@D0xedDevi0 ↗</a>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Canonical Cred", state.profile.credScore ?? "Unknown", "Helixa profile API"],
            ["Directory Cred", state.directory.credScore ?? "Unknown", state.directory.cachedAt ? `Cache ${new Date(state.directory.cachedAt).toLocaleString("en-US", { timeZone: "UTC" })} UTC` : "Directory API"],
            ["Points", state.profile.points ?? "Unknown", "Helixa points"],
            ["Traits", state.profile.traitCount ?? "Unknown", "Canonical trait count"],
          ].map(([label, value, detail]) => <article key={String(label)} className="rounded-2xl border border-white/10 bg-white/[0.035] p-5"><p className="text-xs font-bold uppercase tracking-widest text-slate-500">{label}</p><p className="mt-2 text-3xl font-black text-white">{value}</p><p className="mt-2 text-xs text-slate-500">{detail}</p></article>)}
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <article className="rounded-3xl border border-white/10 bg-white/[0.035] p-7">
            <h2 className="text-xl font-black">Verification receipts</h2>
            <div className="mt-5 space-y-3 text-sm">
              {[ ["Wallet ownership", state.identity.ownerMatches], ["Helixa canonical verified", state.profile.verified === true], ["SIWA + X traits", state.profile.verified === true], ["GitHub linked", state.profile.github === "BasedNUKEM"], ["Soulbound", state.profile.soulbound === true] ].map(([name, ok]) => <div key={String(name)} className="flex items-center justify-between border-b border-white/5 pb-3"><span className="text-slate-300">{name}</span>{badge(Boolean(ok), "CONFIRMED", name === "Soulbound" ? "NOT SOULBOUND" : "UNCONFIRMED")}</div>)}
            </div>
          </article>
          <article className="rounded-3xl border border-white/10 bg-white/[0.035] p-7">
            <h2 className="text-xl font-black">Integrity observations</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">Status is reported honestly. A working canonical profile does not erase stale directory data or a broken report endpoint.</p>
            <ul className="mt-5 space-y-3 text-sm text-slate-300">
              <li>• Aura image: <strong>{state.services.aura}</strong></li>
              <li>• Metadata endpoint: <strong>{state.services.metadata}</strong></li>
              <li>• Onchain Report API: <strong>{state.services.report}</strong>{state.services.reportDetail ? ` — ${state.services.reportDetail}` : ""}</li>
              <li>• Profile/directory mismatches: <strong>{state.integrity.mismatches.length ? state.integrity.mismatches.join(", ") : "none"}</strong></li>
            </ul>
          </article>
        </section>

        <p className="mt-8 text-center text-xs text-slate-600">Last checked {new Date(state.checkedAt).toLocaleString("en-US", { timeZone: "UTC" })} UTC · Read-only · Revalidated every 5 minutes</p>
      </div>
    </main>
  );
}

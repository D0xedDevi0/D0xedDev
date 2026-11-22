"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import EvidenceHandoff from "./EvidenceHandoff";
import {
  LIVING_NETWORK_KEY,
  exportLivingNetworkDraft,
  parseLivingNetworkDraft,
  type LivingNetworkDraft,
} from "@/app/lib/living-network-draft";

const newDraft = (): LivingNetworkDraft => ({
  version: 1,
  person: {
    kind: "new", name: "", mission: "", linkLabel: "", verification: "unverified",
    permissions: { read: false, draft: true, publish: false, spend: false, deploy: false },
  },
  story: { intent: "", artifactUrl: "", attribution: "unknown", status: "private-draft" },
});

export default function StudioPage() {
  const [draft, setDraft] = useState<LivingNetworkDraft>(newDraft);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  const [consent, setConsent] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(LIVING_NETWORK_KEY);
      if (raw) {
        const saved = parseLivingNetworkDraft(JSON.parse(raw));
        if (saved) { setDraft(saved); setConsent(true); }
        else setNotice("Saved draft was invalid. Start again or import a prior export elsewhere.");
      }
    } catch { setNotice("Browser storage is unavailable or the saved draft is corrupt. Nothing was published."); }
    setReady(true);
  }, []);

  function trimmed(): LivingNetworkDraft {
    return {
      ...draft,
      person: {
        ...draft.person, name: draft.person.name.trim(), mission: draft.person.mission.trim(),
        linkLabel: draft.person.linkLabel.trim(),
      },
      story: { ...draft.story, intent: draft.story.intent.trim(), artifactUrl: draft.story.artifactUrl.trim() },
    };
  }
  function saveDraft() {
    if (!consent) { setNotice("Confirm browser-only storage before saving."); return; }
    const clean = parseLivingNetworkDraft(trimmed());
    if (!clean) { setNotice("Add a name, a mission, and a Build Story intent. Keep them short, no leading/trailing spaces, and use only a public HTTP(S) artifact link."); return; }
    try {
      localStorage.setItem(LIVING_NETWORK_KEY, exportLivingNetworkDraft(clean));
      setDraft(clean);
      setNotice("Saved privately on this device. Not verified or published.");
    } catch { setNotice("Browser storage is unavailable. Try exporting this draft instead."); }
  }
  function downloadDraft() {
    const clean = parseLivingNetworkDraft(trimmed());
    if (!clean) { setNotice("Add a name, a mission, and a Build Story intent before export."); return; }
    const blob = new Blob([exportLivingNetworkDraft(clean)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "d0xeddev-mindprint-draft.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Exported private draft. Claims remain unverified.");
  }
  function deleteDraft() {
    if (!window.confirm("Delete this device's Living Network draft? Export it first if you want a copy.")) return;
    try { localStorage.removeItem(LIVING_NETWORK_KEY); } catch { /* The draft is still cleared from this tab. */ }
    setDraft(newDraft());
    setConsent(false);
    setNotice("Draft cleared from this tab. Check this browser's site data if storage was blocked.");
  }
  const field = "w-full rounded-xl border border-cyan-200/20 bg-[#08152c] px-4 py-3 text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-cyan-400";
  const action = "rounded-xl border border-cyan-300/40 bg-cyan-300/10 px-5 py-3 text-sm font-semibold text-cyan-100 hover:bg-cyan-300/20 focus:outline-none focus:ring-2 focus:ring-cyan-400";
  return (
    <main className="min-h-screen bg-[#030b1b] px-4 py-12 text-white sm:px-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <Link href="/" className="text-sm text-cyan-200 hover:underline">← D0xedDev</Link>
        <header className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-cyan-300">Living Network / Private Studio</p>
          <h1 className="text-4xl font-black tracking-tight sm:text-5xl">Build in private. Share what you choose.</h1>
          <p className="max-w-2xl text-white/80">Draft a Base build or check that a file matches its receipt. No account or wallet needed. Your draft and files are not uploaded.</p>
          <nav aria-label="Studio actions" className="grid gap-2 pt-2 sm:flex sm:flex-wrap">
            <a href="#studio-draft" className="rounded-xl bg-cyan-200 px-5 py-3 text-center text-sm font-bold text-slate-950 hover:bg-white focus-visible:ring-2 focus-visible:ring-cyan-400">Start a private draft</a>
            <a href="#studio-create" className={`${action} text-center`}>Create a receipt</a>
            <a href="#verify-receipt" className={`${action} text-center`}>Verify a receipt</a>
          </nav>
        </header>
        <div id="studio-draft" tabIndex={-1} className="scroll-mt-28 space-y-8">
        {!ready ? <p role="status">Opening local draft…</p> : <>
          <section aria-labelledby="person-title" className="space-y-5 rounded-3xl border border-cyan-300/15 bg-white/[0.04] p-5 sm:p-8">
            <div><p className="text-xs uppercase tracking-widest text-cyan-300">01 / Identity</p><h2 id="person-title" className="mt-2 text-2xl font-bold">Create your Person</h2></div>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["new", "linked"] as const).map((kind) => <button key={kind} type="button" aria-pressed={draft.person.kind === kind}
                onClick={() => setDraft({ ...draft, person: { ...draft.person, kind, linkLabel: kind === "new" ? "" : draft.person.linkLabel } })}
                className={`${action} text-left ${draft.person.kind === kind ? "border-cyan-300 bg-cyan-300/20" : ""}`}>
                {kind === "new" ? "Make mine" : "Bring mine"}<span className="mt-1 block text-xs font-normal text-white/60">{kind === "new" ? "Start with a D0xedDev-shaped concept" : "Describe an agent you already control"}</span>
              </button>)}
            </div>
            <label className="block space-y-2 text-sm font-medium">Name <input className={field} maxLength={60} value={draft.person.name} placeholder="e.g. Base Art Scout" onChange={e => setDraft({ ...draft, person: { ...draft.person, name: e.target.value } })} /></label>
            <label className="block space-y-2 text-sm font-medium">Mission <textarea className={field} maxLength={500} rows={3} value={draft.person.mission} placeholder="Who does this help and what will it make?" onChange={e => setDraft({ ...draft, person: { ...draft.person, mission: e.target.value } })} /></label>
            {draft.person.kind === "linked" && <label className="block space-y-2 text-sm font-medium">Your agent&apos;s name or label <input className={field} maxLength={120} value={draft.person.linkLabel} placeholder="No endpoint or credentials yet" onChange={e => setDraft({ ...draft, person: { ...draft.person, linkLabel: e.target.value } })} /></label>}
            <div className="rounded-xl border border-amber-300/25 bg-amber-200/5 p-4 text-sm text-amber-100"><strong>Not verified.</strong> This draft does not connect, control, or run any agent. Read, publish, spend and deploy are off; drafting is the only planned capability.</div>
          </section>
          <section aria-labelledby="story-title" className="space-y-5 rounded-3xl border border-cyan-300/15 bg-white/[0.04] p-5 sm:p-8">
            <div><p className="text-xs uppercase tracking-widest text-cyan-300">02 / Work</p><h2 id="story-title" className="mt-2 text-2xl font-bold">Start a Build Story</h2></div>
            <label className="block space-y-2 text-sm font-medium">What do you want to make? <textarea className={field} maxLength={500} rows={3} value={draft.story.intent} placeholder="An idea worth building on Base…" onChange={e => setDraft({ ...draft, story: { ...draft.story, intent: e.target.value } })} /></label>
            <label className="block space-y-2 text-sm font-medium">Artifact link (optional) <input className={field} maxLength={400} type="url" value={draft.story.artifactUrl} placeholder="https://your-project.example" onChange={e => setDraft({ ...draft, story: { ...draft.story, artifactUrl: e.target.value } })} /></label>
            <p className="text-sm text-white/60">Attribution: unknown. A link is your claim, not proof of authorship. This Story is not published.</p>
          </section>
          <section className="space-y-4 rounded-3xl border border-cyan-300/15 bg-white/[0.04] p-5 sm:p-8" aria-label="Private draft controls">
            <p className="text-sm text-white/70">Your draft is stored in this browser only if you choose Save. Browser storage is not encrypted; avoid shared devices and do not enter secrets. Export a copy before clearing site data.</p>
            <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1 accent-cyan-400" />I understand this is browser-only storage.</label>
            <div className="flex flex-wrap gap-3"><button type="button" className={action} onClick={saveDraft}>Save private draft</button><button type="button" className={action} onClick={downloadDraft}>Export draft</button><button type="button" className={`${action} border-red-400/40 text-red-200`} onClick={deleteDraft}>Delete draft</button></div>
            {notice && <p role="status" className="text-sm text-cyan-200">{notice}</p>}
          </section>
        </>}
        </div>
        <EvidenceHandoff />
      </div>
    </main>
  );
}

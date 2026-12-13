import Link from "next/link";
import PageContainer from "@/app/components/PageContainer";

const BENCH = { date: "2026-12-13", corpus: 3683, probes: 80, k: 5 };

const FAMILIES = [
  { key: "rare_terms", label: "3 identifying words" },
  { key: "natural", label: "opening 10 words" },
  { key: "openings_25w", label: "opening 25 words" },
  { key: "synonym_12w", label: "synonym swap" },
];

const RUNS = [
  {
    config: "dense + bow",
    detail: "library defaults",
    hit: { rare_terms: 0.17, natural: 0.3, openings_25w: 0.46, synonym_12w: 0.87 },
    p50: "~58ms",
    production: false,
  },
  {
    config: "hybrid + bow",
    detail: "two legs, same signal",
    hit: { rare_terms: 0.17, natural: 0.3, openings_25w: 0.46, synonym_12w: null },
    p50: "~110ms",
    production: false,
  },
  {
    config: "bm25",
    detail: "lexical only",
    hit: { rare_terms: 0.42, natural: 0.52, openings_25w: 0.56, synonym_12w: 0.91 },
    p50: "3-8ms",
    production: false,
  },
  {
    config: "hybrid + bm25",
    detail: "this deployment",
    hit: { rare_terms: 0.46, natural: 0.56, openings_25w: 0.63, synonym_12w: 0.91 },
    p50: "69-86ms",
    production: true,
  },
];

const pct = (v: number | null) => (v === null ? "n/a" : `${Math.round(v * 100)}%`);

export default function RecallBenchmarkPage() {
  return (
    <PageContainer>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-20">
        <div className="mb-10">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold bg-base-blue/10 border border-base-blue/30 text-base-blue mb-4">
            MEASURED, NOT ASSERTED
          </span>
          <h1 className="text-4xl sm:text-5xl font-black text-white tracking-[-0.03em] mb-4">
            Recall, <span className="text-base-blue">measured</span>
          </h1>
          <p className="text-lg text-white/50 max-w-2xl leading-relaxed">
            A retrieval benchmark for NEURAL_MESH: {BENCH.probes} probes against{" "}
            {BENCH.corpus.toLocaleString()} live memories, no LLM in the loop.
            The ground truth is the store itself.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-10">
          {[
            { value: "63%", label: "hit@5, 25-word queries" },
            { value: "74ms", label: "median latency" },
            { value: "10-20x", label: "BM25 cheaper than dense" },
            { value: "108ms", label: "p95 worst family" },
          ].map((s) => (
            <div key={s.label} className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <div className="text-2xl font-black text-white">{s.value}</div>
              <div className="text-[11px] text-white/40 mt-1 leading-snug">{s.label}</div>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-white/10 overflow-hidden mb-4">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-white/[0.03] text-left">
                  <th className="px-4 py-3 font-semibold text-white/70">Config</th>
                  {FAMILIES.map((f) => (
                    <th key={f.key} className="px-4 py-3 font-semibold text-white/70 whitespace-nowrap">
                      {f.label}
                    </th>
                  ))}
                  <th className="px-4 py-3 font-semibold text-white/70">p50</th>
                </tr>
              </thead>
              <tbody>
                {RUNS.map((r) => (
                  <tr
                    key={r.config}
                    className={
                      r.production
                        ? "bg-base-blue/[0.07] border-t border-base-blue/20"
                        : "border-t border-white/5"
                    }
                  >
                    <td className="px-4 py-3">
                      <div className="font-mono text-white/90">{r.config}</div>
                      <div className="text-[11px] text-white/35">{r.detail}</div>
                    </td>
                    {FAMILIES.map((f) => (
                      <td key={f.key} className="px-4 py-3 font-mono text-white/70">
                        {pct(r.hit[f.key as keyof typeof r.hit])}
                      </td>
                    ))}
                    <td className="px-4 py-3 font-mono text-white/60 whitespace-nowrap">{r.p50}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p className="text-[11px] text-white/35 mb-10">
          hit@{BENCH.k} = share of probes whose source memory was returned in the top {BENCH.k}.
          Measured {BENCH.date} on {BENCH.corpus.toLocaleString()} memories longer than 140 characters.
          The synonym family replaces 2 of the opening 12 words with fixed synonyms (n=46); a two-word
          swap is mild, so read it as lexical-mismatch tolerance, not full paraphrase. n/a = not measured.
        </p>

        <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.04] p-5 mb-10">
          <h2 className="text-sm font-bold text-amber-300 mb-2">The finding worth acting on</h2>
          <p className="text-sm text-white/60 leading-relaxed">
            With the hashed bag-of-words lexical backend,{" "}
            <span className="font-mono text-white/80">hybrid</span> returns a byte-identical
            ranking to <span className="font-mono text-white/80">dense</span> while costing twice
            the latency. Both legs scored the same thing, so the fusion added cost and no signal.
            BM25 is the only lexical leg with independent signal, and it is an order of magnitude
            cheaper than dense. Hybrid is not two signals until you check which backend the
            second leg is using. Lexical-only was tried here: it is 10x faster but loses 4 to 7
            points on the first three families, so this deployment pays the 60ms and keeps hybrid.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 mb-10">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-5">
            <h2 className="text-sm font-bold text-white mb-3">How a probe is built</h2>
            <ul className="space-y-2 text-[13px] text-white/50 leading-relaxed">
              <li>Sample real memories from the store, not hand-written examples.</li>
              <li>Build the query from the memory&apos;s own most identifying words.</li>
              <li>Score a hit by content, so returning a near-duplicate twin counts as a hit.</li>
              <li>Skip probes whose wording appears in more than three rows. They cannot identify one memory.</li>
              <li>Letters-only tokens, so timestamps and file paths never win the rarity contest.</li>
            </ul>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-5">
            <h2 className="text-sm font-bold text-white mb-3">What this does not prove</h2>
            <ul className="space-y-2 text-[13px] text-white/50 leading-relaxed">
              <li>Retrieval is not answer quality. No model reads these results here.</li>
              <li>Probes reuse stored wording, so paraphrase queries are untested. That is why dense stays in the mix.</li>
              <li>One deployment&apos;s corpus. Different memories would score differently.</li>
              <li>It measures recall, not precision or ordering quality over a long queue.</li>
            </ul>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-5">
          <h2 className="text-sm font-bold text-white mb-2">Reproduce it</h2>
          <p className="text-[13px] text-white/50 mb-3">
            The harness lives next to the store and imports the live mesh read-only:
          </p>
          <pre className="rounded-lg bg-black/40 border border-white/5 p-3 text-[12px] text-white/60 overflow-x-auto">
            <code>{`python3 scripts/bench_recall.py --n 80 --k 5 --mode default

# production config (the systemd unit sets both; export them to match it)
NEURAL_MESH_DEFAULT_RECALL=hybrid NEURAL_MESH_LEXICAL_BACKEND=bm25 \\
  python3 scripts/bench_recall.py --n 80 --k 5`}</code>
          </pre>
          <p className="text-[11px] text-white/35 mt-3">
            Library defaults are not deployment config. The service reads both settings at
            import, so an unsuffixed run measures a different retriever than production.
          </p>
        </div>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            href="/learn"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-base-blue text-black font-semibold text-sm hover:bg-base-blue/90"
          >
            Back to Learn
          </Link>
          <Link
            href="/revenue"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-white/15 text-white/70 font-semibold text-sm hover:text-white"
          >
            How revenue is counted
          </Link>
        </div>
      </div>
    </PageContainer>
  );
}

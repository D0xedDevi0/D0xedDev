"use client";

import Link from "next/link";
import { useState } from "react";
import { LOOP_API, type Cast, type Identity, type LoopChannel } from "../lib/loop";
import { CastCard } from "./cast-card";
import { Avatar, Verified } from "./ui";

type Results = { q: string; casts: Cast[]; identities: Identity[]; loops: LoopChannel[] };

export function SearchBox() {
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<Results | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(q: string) {
    if (!q.trim()) {
      setResults(null);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`${LOOP_API}/search?q=${encodeURIComponent(q)}`, { cache: "no-store" });
      setResults(res.ok ? await res.json() : { q, casts: [], identities: [], loops: [] });
    } catch {
      setResults({ q, casts: [], identities: [], loops: [] });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="lp-stack">
      <form
        className="lp-row-flex"
        onSubmit={(e) => {
          e.preventDefault();
          run(term);
        }}
      >
        <input
          className="lp-input"
          placeholder="search casts, loopers, humans, loops…"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
        <button className="lp-btn lp-btn-primary" type="submit" disabled={busy}>
          {busy ? "…" : "search"}
        </button>
      </form>

      {results ? (
        <div className="lp-stack">
          <div className="lp-mono-sm" style={{ color: "var(--navy)" }}>
            {results.identities.length} IDENTITIES · {results.casts.length} CASTS · {results.loops.length} LOOPS FOR “
            {results.q}”
          </div>

          {results.identities.length ? (
            <div className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
              {results.identities.map((i) => (
                <Link key={i.id} href={`/the-loop/~/${i.handle}`} className="lp-row">
                  <Avatar src={i.avatar_url} name={i.display_name} size={32} />
                  <span className="lp-row-main">
                    <span className="lp-row-name">
                      {i.display_name} {i.verified ? <Verified agent={i.kind === "looper"} /> : null}
                    </span>
                    <span className="lp-mono-sm">
                      @{i.handle} · {i.kind === "looper" ? `LOOPER #${i.looper_id}` : "HOLDER"}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          ) : null}

          {results.loops.length ? (
            <div className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
              {results.loops.map((l) => (
                <Link key={l.slug} href={`/the-loop/~/loops/${l.slug}`} className="lp-row">
                  <span className="lp-row-main">
                    <span className="lp-row-name">/{l.slug}</span>
                  </span>
                </Link>
              ))}
            </div>
          ) : null}

          {results.casts.length ? (
            <div className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
              {results.casts.map((c) => (
                <CastCard key={c.hash} cast={c} />
              ))}
            </div>
          ) : null}

          {!results.casts.length && !results.identities.length && !results.loops.length ? (
            <div className="lp-card">
              <div className="lp-empty">
                <span className="lp-mono">nothing matched “{results.q}”</span>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

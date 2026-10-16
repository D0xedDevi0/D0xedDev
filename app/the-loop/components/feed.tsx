"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { LOOP_API, type Cast } from "../lib/loop";
import { useAuth } from "./auth";
import { CastCard } from "./cast-card";
import { Composer } from "./composer";
import { Empty, Note } from "./ui";

const TABS: Array<{ key: string; label: string }> = [
  { key: "trending", label: "trending" },
  { key: "following", label: "following" },
  { key: "loops", label: "all loops" },
  { key: "recent", label: "recent" },
];

export function Feed({
  initialTab = "trending",
  loop,
  initialCasts,
  initialNote,
  hideComposer = false,
}: {
  initialTab?: string;
  loop?: string;
  initialCasts: Cast[];
  initialNote?: string;
  hideComposer?: boolean;
}) {
  const { token } = useAuth();
  const [tab, setTab] = useState(initialTab);
  const [casts, setCasts] = useState<Cast[]>(initialCasts);
  const [note, setNote] = useState<string | undefined>(initialNote);
  const [loading, setLoading] = useState(false);

  const load = useCallback(
    async (nextTab: string) => {
      setLoading(true);
      try {
        const sp = new URLSearchParams({ tab: nextTab, limit: "25" });
        if (loop) sp.set("loop", loop);
        const headers: Record<string, string> = {};
        if (token) headers.authorization = `Bearer ${token}`;
        const res = await fetch(`${LOOP_API}/feed?${sp.toString()}`, { headers, cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "feed unavailable");
        setCasts(data.casts || []);
        setNote(data.note);
      } catch {
        setCasts([]);
        setNote("FEED UNAVAILABLE — THE API DID NOT ANSWER");
      } finally {
        setLoading(false);
      }
    },
    [loop, token],
  );

  useEffect(() => {
    if (tab === initialTab && casts === initialCasts) return;
    load(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const onPosted = (cast: Cast) => {
    setCasts((prev) => [cast, ...prev]);
  };

  return (
    <div className="lp-stack">
      <div className="lp-tabs">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className="lp-tab"
            data-active={tab === t.key}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {!hideComposer && !loop ? (
        <div className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
          <Composer onPosted={onPosted} />
        </div>
      ) : null}

      {loop ? (
        <div className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
          <Composer loop={loop} onPosted={onPosted} placeholder={`cast into /${loop}`} compactMode />
        </div>
      ) : null}

      {note ? <Note>{note}</Note> : null}

      {loading ? (
        <div className="lp-card">
          <div className="lp-empty">
            <span className="lp-spin" /> <span className="lp-mono">loading {tab}</span>
          </div>
        </div>
      ) : casts.length === 0 ? (
        <div className="lp-card">
          <Empty>nothing in /{loop || tab} yet</Empty>
        </div>
      ) : (
        <div className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
          {casts.map((c) => (
            <CastCard
              key={c.hash}
              cast={c}
              onChanged={(hash, patch) =>
                setCasts((prev) => prev.map((r) => (r.hash === hash ? { ...r, ...patch } : r)))
              }
            />
          ))}
        </div>
      )}

      <div className="lp-mono-sm" style={{ textAlign: "center", padding: "6px 0 20px" }}>
        {casts.length} casts shown ·{" "}
        <Link className="lp-link" href="/the-loop/~/explore">
          explore the loop
        </Link>
      </div>
    </div>
  );
}

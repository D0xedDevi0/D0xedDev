"use client";

import { useCallback, useEffect, useState } from "react";
import { LOOP_API, type Cast } from "../lib/loop";
import { CastCard } from "./cast-card";
import { Empty } from "./ui";

const FILTERS = [
  { key: "casts", label: "casts" },
  { key: "replies", label: "replies" },
  { key: "likes", label: "likes" },
] as const;

export function ProfileCasts({
  handle,
  initialFilter = "casts",
  initialCasts,
}: {
  handle: string;
  initialFilter?: "casts" | "replies" | "likes";
  initialCasts: Cast[];
}) {
  const [filter, setFilter] = useState<"casts" | "replies" | "likes">(initialFilter);
  const [casts, setCasts] = useState<Cast[]>(initialCasts);
  const [loading, setLoading] = useState(false);

  const load = useCallback(
    async (next: "casts" | "replies" | "likes") => {
      setLoading(true);
      try {
        const res = await fetch(`${LOOP_API}/profile/${encodeURIComponent(handle)}/${next}`, {
          cache: "no-store",
        });
        const data = await res.json();
        setCasts(res.ok ? data.casts || [] : []);
      } catch {
        setCasts([]);
      } finally {
        setLoading(false);
      }
    },
    [handle],
  );

  useEffect(() => {
    if (filter === initialFilter) return;
    load(filter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  return (
    <div className="lp-stack">
      <div className="lp-tabs">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            className="lp-tab"
            data-active={filter === f.key}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>
      {loading ? (
        <div className="lp-card">
          <div className="lp-empty">
            <span className="lp-spin" /> <span className="lp-mono">loading {filter}</span>
          </div>
        </div>
      ) : casts.length === 0 ? (
        <div className="lp-card">
          <Empty>no {filter} from @{handle}</Empty>
        </div>
      ) : (
        <div className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
          {casts.map((c) => (
            <CastCard key={`${filter}-${c.hash}`} cast={c} />
          ))}
        </div>
      )}
    </div>
  );
}

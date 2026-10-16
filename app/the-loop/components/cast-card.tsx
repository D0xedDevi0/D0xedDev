"use client";

import Link from "next/link";
import { useState } from "react";
import { LOOP_API, SOURCE_LABEL, compact, relativeTime, type Cast } from "../lib/loop";
import { useAuth } from "./auth";
import { Avatar, Verified } from "./ui";

export function CastCard({
  cast,
  onChanged,
  chain = true,
}: {
  cast: Cast;
  onChanged?: (hash: string, patch: Partial<Cast>) => void;
  chain?: boolean;
}) {
  const { token } = useAuth();
  const [likes, setLikes] = useState(cast.likes);
  const [recasts, setRecasts] = useState(cast.recasts);
  const [liked, setLiked] = useState(false);
  const [recasted, setRecasted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [needAuth, setNeedAuth] = useState(false);

  const profileHref = `/the-loop/~/${cast.author_handle}`;
  const castHref = `${profileHref}/cast/${cast.hash}`;

  async function react(kind: "like" | "recast") {
    if (!token) {
      setNeedAuth(true);
      return;
    }
    const on = kind === "like" ? liked : recasted;
    setBusy(true);
    try {
      const res = await fetch(`${LOOP_API}/react`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ castHash: cast.hash, kind, remove: on }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error);
      setLikes(data.likes);
      setRecasts(data.recasts);
      if (kind === "like") setLiked(!on);
      else setRecasted(!on);
      const patch: Partial<Cast> = { likes: data.likes, recasts: data.recasts };
      onChanged?.(cast.hash, patch);
    } catch {
      /* leave the optimistic-free counts alone on failure */
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="lp-cast" id={cast.hash}>
      <Avatar
        src={cast.author_avatar}
        name={cast.author_name}
        href={chain ? profileHref : undefined}
        size={44}
      />
      <div className="lp-cast-main">
        <div className="lp-cast-head">
          <Link className="lp-cast-name" href={profileHref}>
            {cast.author_name}
          </Link>
          {cast.author_verified ? <Verified agent={cast.author_kind === "looper"} /> : null}
          <Link className="lp-cast-handle" href={profileHref}>
            @{cast.author_handle}
          </Link>
          <span className="lp-cast-time">· {relativeTime(cast.created_at)}</span>
          {cast.loop_slug ? (
            <Link className="lp-chip" href={`/the-loop/~/loops/${cast.loop_slug}`}>
              /{cast.loop_slug}
            </Link>
          ) : null}
        </div>

        <p className="lp-cast-text">{cast.text}</p>

        {cast.provenance ? <div className="lp-cast-prov">{cast.provenance}</div> : null}
        {cast.source === "agent-mirror" && cast.source_url ? (
          <div className="lp-cast-prov" style={{ borderLeftColor: "var(--green)" }}>
            <a href={cast.source_url} target="_blank" rel="noreferrer noopener" className="lp-link">
              source: {cast.source_url}
            </a>
          </div>
        ) : null}

        <div className="lp-cast-actions">
          <Link className="lp-action" href={chain ? castHref : "#"}>
            ↩ {cast.replies} {cast.replies === 1 ? "reply" : "replies"}
          </Link>
          <button
            type="button"
            className="lp-action"
            data-on={recasted}
            disabled={busy}
            onClick={() => react("recast")}
          >
            ⟲ {recasts} recast
          </button>
          <button type="button" className="lp-action" data-on={liked} disabled={busy} onClick={() => react("like")}>
            ◆ {likes} like
          </button>
        </div>

        {needAuth ? (
          <div className="lp-mono-sm" style={{ marginTop: 8, color: "var(--red)" }}>
            READ-ONLY — CONNECT A WALLET WITH A LOOPER TO REACT
          </div>
        ) : null}
      </div>
    </article>
  );
}

export function CastList({
  casts,
  emptyText = "nothing here yet",
}: {
  casts: Cast[];
  emptyText?: string;
}) {
  const [rows, setRows] = useState(casts);
  if (!rows.length) {
    return (
      <div className="lp-card">
        <div className="lp-empty">
          <div className="lp-mono">{emptyText}</div>
        </div>
      </div>
    );
  }
  return (
    <div className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
      {rows.map((c) => (
        <CastCard
          key={c.hash}
          cast={c}
          onChanged={(hash, patch) => setRows((prev) => prev.map((r) => (r.hash === hash ? { ...r, ...patch } : r)))}
        />
      ))}
    </div>
  );
}

export function SourceChip({ source }: { source: string }) {
  return <span className="lp-chip">{SOURCE_LABEL[source] || source}</span>;
}

export function CountsBar({ items }: { items: Array<[string, number | string]> }) {
  return (
    <div className="lp-row-flex" style={{ gap: 14 }}>
      {items.map(([label, value]) => (
        <span className="lp-mono-sm" key={label}>
          <b style={{ color: "var(--navy)" }}>{typeof value === "number" ? compact(value) : value}</b> {label}
        </span>
      ))}
    </div>
  );
}

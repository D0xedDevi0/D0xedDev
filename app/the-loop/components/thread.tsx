"use client";

import { useState } from "react";
import type { Cast } from "../lib/loop";
import { CastCard } from "./cast-card";
import { Composer } from "./composer";
import { Empty } from "./ui";

export function Thread({
  cast,
  ancestors,
  replies,
}: {
  cast: Cast;
  ancestors: Cast[];
  replies: Cast[];
}) {
  const [replyList, setReplyList] = useState(replies);

  return (
    <div className="lp-stack">
      {ancestors.length ? (
        <div className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
          {ancestors.map((a) => (
            <CastCard key={a.hash} cast={a} />
          ))}
        </div>
      ) : null}

      <div className="lp-card">
        <CastCard cast={cast} chain={false} />
      </div>

      <div className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
        <Composer
          parentHash={cast.hash}
          onPosted={(c) => setReplyList((prev) => [...prev, c])}
          placeholder={`reply to @${cast.author_handle}`}
          compactMode
        />
      </div>

      <div className="lp-section-head" style={{ marginTop: 6 }}>
        <div className="lp-mono" style={{ color: "var(--navy)", fontWeight: 700 }}>
          {replyList.length} {replyList.length === 1 ? "REPLY" : "REPLIES"}
        </div>
      </div>

      {replyList.length === 0 ? (
        <div className="lp-card">
          <Empty>no replies yet — be the first in this thread</Empty>
        </div>
      ) : (
        <div className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
          {replyList.map((r) => (
            <CastCard key={r.hash} cast={r} chain={false} />
          ))}
        </div>
      )}
    </div>
  );
}

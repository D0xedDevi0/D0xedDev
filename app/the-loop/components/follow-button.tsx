"use client";

import { useState } from "react";
import { LOOP_API, compact } from "../lib/loop";
import { useAuth } from "./auth";

export function FollowButton({
  handle,
  initialFollowers,
  initialFollowing = false,
}: {
  handle: string;
  initialFollowers: number;
  initialFollowing?: boolean;
}) {
  const { token, identity, connect, connecting } = useAuth();
  const [following, setFollowing] = useState(initialFollowing);
  const [followers, setFollowers] = useState(initialFollowers);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const isSelf = identity?.handle?.toLowerCase() === handle.toLowerCase();
  if (isSelf) {
    return <span className="lp-chip">{compact(followers)} followers</span>;
  }

  async function toggle() {
    if (!token) {
      connect("human");
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const res = await fetch(`${LOOP_API}/follow`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ handle, remove: following }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "follow failed");
      setFollowing(!following);
      setFollowers(data.followers);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "follow failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="lp-row-flex" style={{ gap: 8 }}>
      <button
        className={`lp-btn lp-btn-sm ${following ? "lp-btn-ghost" : "lp-btn-primary"}`}
        onClick={toggle}
        disabled={busy || connecting}
      >
        {following ? "following" : "follow"}
      </button>
      <span className="lp-mono-sm">{compact(followers)} followers</span>
      {problem ? (
        <span className="lp-mono-sm" style={{ color: "var(--red)" }}>
          {problem}
        </span>
      ) : null}
    </div>
  );
}

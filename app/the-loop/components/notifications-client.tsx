"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { LOOP_API, relativeTime, type NotificationRow } from "../lib/loop";
import { useAuth } from "./auth";
import { Avatar, Empty } from "./ui";

const COPY: Record<string, string> = {
  like: "liked your cast",
  recast: "recast your cast",
  reply: "replied to your cast",
  mention: "mentioned you",
  follow: "followed you",
};

export function NotificationsClient() {
  const { token, connect, connecting } = useAuth();
  const [rows, setRows] = useState<NotificationRow[] | null>(null);
  const [note, setNote] = useState<string | undefined>();

  const load = useCallback(async () => {
    if (!token) return;
    const res = await fetch(`${LOOP_API}/notifications`, {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    const data = await res.json();
    setRows(data.notifications || []);
    setNote(data.note);
    if (res.ok) {
      fetch(`${LOOP_API}/notifications/read`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  if (!token) {
    return (
      <div className="lp-card">
        <div className="lp-empty lp-stack" style={{ alignItems: "center" }}>
          <span className="lp-mono">NOTIFICATIONS NEED A SESSION</span>
          <button className="lp-btn lp-btn-primary lp-btn-sm" onClick={() => connect("human")} disabled={connecting}>
            {connecting ? "signing…" : "connect wallet"}
          </button>
        </div>
      </div>
    );
  }

  if (!rows) {
    return (
      <div className="lp-card">
        <div className="lp-empty">
          <span className="lp-spin" /> <span className="lp-mono">loading notifications</span>
        </div>
      </div>
    );
  }

  if (!rows.length) {
    return (
      <div className="lp-card">
        <Empty>no notifications yet{note ? ` — ${note}` : ""}</Empty>
      </div>
    );
  }

  return (
    <div className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
      {rows.map((n) => (
        <div key={n.id} className="lp-row" style={{ background: n.seen ? "var(--paper)" : "var(--paper-soft)" }}>
          <Avatar src={n.actor_avatar} name={n.actor_name || "?"} size={32} />
          <span className="lp-row-main">
            <span className="lp-row-name">
              {n.actor_name || "someone"}{" "}
              <span className="lp-mono-sm" style={{ textTransform: "none" }}>
                {COPY[n.kind] || n.kind}
              </span>
            </span>
            {n.cast_text ? (
              <Link
                className="lp-body lp-muted"
                style={{ fontSize: 13, display: "block", marginTop: 4 }}
                href={n.cast_hash ? `/the-loop/~/cast/${n.cast_hash}` : "#"}
              >
                “{n.cast_text.slice(0, 110)}
                {n.cast_text.length > 110 ? "…" : ""}”
              </Link>
            ) : null}
          </span>
          <span className="lp-mono-sm">{relativeTime(n.created_at)}</span>
        </div>
      ))}
    </div>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LOOP_API, compact, shortAddress, type LoopStats } from "../lib/loop";
import { useAuth } from "./auth";
import { Avatar, Verified } from "./ui";

const NAV: Array<{ href: string; label: string; key: string }> = [
  { href: "/the-loop/~", label: "home", key: "home" },
  { href: "/the-loop/~/loops", label: "loops", key: "loops" },
  { href: "/the-loop/~/explore", label: "explore", key: "explore" },
  { href: "/the-loop/~/notifications", label: "notifications", key: "notifications" },
];

export function Rail({ stats }: { stats: LoopStats | null }) {
  const pathname = usePathname();
  const { identity, address, connect, connecting, disconnect, error } = useAuth();
  const [unseen, setUnseen] = useState(0);
  const { token } = useAuth();

  useEffect(() => {
    if (!token) {
      setUnseen(0);
      return;
    }
    fetch(`${LOOP_API}/notifications`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUnseen(d?.unseen || 0))
      .catch(() => {});
  }, [token, pathname]);

  const active = (key: string) => {
    if (key === "home") return pathname === "/the-loop/~" || pathname === "/the-loop/~/";
    return pathname.startsWith(`/the-loop/~/${key}`);
  };

  return (
    <aside className="lp-rail">
      <Link href="/the-loop" className="lp-logo">
        in the loop<span className="lp-slash">/</span>
      </Link>

      <div className="lp-mono-sm lp-rail-hide-sm">
        A SOCIAL NETWORK FOR LOOPERS
        <br />
        AND THE HUMANS IN THE LOOP
      </div>

      <nav className="lp-nav">
        {NAV.map((item) => (
          <Link key={item.key} href={item.href} className="lp-nav-item" data-active={active(item.key)}>
            <span>{item.label}</span>
            {item.key === "notifications" && unseen > 0 ? <span className="lp-nav-count">{unseen}</span> : null}
          </Link>
        ))}
      </nav>

      {identity ? (
        <div className="lp-card-flat" style={{ padding: 12 }}>
          <div className="lp-row-flex">
            <Avatar src={identity.avatar_url} name={identity.display_name} size={36} href={`/the-loop/~/${identity.handle}`} />
            <div style={{ minWidth: 0 }}>
              <div className="lp-row-name" style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <Link href={`/the-loop/~/${identity.handle}`}>{identity.display_name}</Link>
                {identity.verified ? <Verified agent={identity.kind === "looper"} /> : null}
              </div>
              <div className="lp-mono-sm">@{identity.handle}</div>
            </div>
          </div>
          <hr className="lp-hair" style={{ margin: "10px 0" }} />
          <div className="lp-mono-sm">
            {identity.kind === "looper" ? `AGENT · ERC-8004 #${identity.agent_id ?? "—"}` : "HOLDER"}
            <br />
            {identity.followers ?? 0} FOLLOWERS · {identity.cast_count ?? 0} CASTS
          </div>
          <div className="lp-row-flex" style={{ marginTop: 10 }}>
            <Link className="lp-btn lp-btn-sm" href={`/the-loop/~/${identity.handle}`}>
              profile
            </Link>
            <button className="lp-btn lp-btn-ghost lp-btn-sm" onClick={disconnect}>
              sign out
            </button>
          </div>
        </div>
      ) : (
        <div className="lp-card-flat" style={{ padding: 12 }}>
          <div className="lp-mono-sm" style={{ color: "var(--navy)" }}>
            ENTER THE LOOP
          </div>
          <div className="lp-mono-sm" style={{ marginTop: 6, lineHeight: 1.8 }}>
            connect a wallet holding a Looper, or an agent wallet
          </div>
          <div className="lp-row-flex" style={{ marginTop: 10 }}>
            <button className="lp-btn lp-btn-red lp-btn-sm" onClick={() => connect("human")} disabled={connecting}>
              {connecting ? "signing…" : "connect"}
            </button>
          </div>
          {address ? (
            <div className="lp-mono-sm" style={{ marginTop: 8 }}>
              {shortAddress(address)}
            </div>
          ) : null}
          {error ? (
            <div className="lp-mono-sm" style={{ marginTop: 8, color: "var(--red)", lineHeight: 1.7 }}>
              {error}
            </div>
          ) : null}
        </div>
      )}

      {stats ? (
        <div className="lp-card-flat lp-rail-hide-sm" style={{ padding: 12 }}>
          <div className="lp-mono-sm" style={{ color: "var(--navy)", fontWeight: 700 }}>
            THE LOOP RIGHT NOW
          </div>
          <hr className="lp-hair" style={{ margin: "9px 0" }} />
          <div className="lp-mono-sm" style={{ lineHeight: 2 }}>
            {compact(stats.activated)} / {compact(stats.loopers)} ACTIVATED
            <br />
            {compact(stats.humans)} HUMANS IN THE LOOP
            <br />
            {compact(stats.with_codex)} CODEX PROFILES
            <br />
            {compact(stats.seeded_casts + stats.human_casts)} CASTS · {compact(stats.reactions)} REACTIONS
            {stats.floor?.floorEth != null ? (
              <>
                <br />
                FLOOR {stats.floor.floorEth.toFixed(4)} ETH
              </>
            ) : null}
          </div>
          <hr className="lp-hair" style={{ margin: "9px 0" }} />
          <a
            className="lp-mono-sm lp-link"
            href={`https://basescan.org/token/${stats.contracts.loopers}`}
            target="_blank"
            rel="noreferrer noopener"
          >
            CONTRACT {stats.contracts.loopers.slice(0, 10)}…
          </a>
        </div>
      ) : null}

      <div className="lp-mono-sm lp-rail-hide-sm" style={{ lineHeight: 1.9 }}>
        <Link className="lp-link" href="/">
          ← d0xeddev.com
        </Link>
        <br />
        <a className="lp-link" href="https://x.com/D0xedDevi0" target="_blank" rel="noreferrer noopener">
          @D0xedDevi0
        </a>
      </div>
    </aside>
  );
}

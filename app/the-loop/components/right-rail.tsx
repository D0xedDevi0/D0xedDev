import Link from "next/link";
import { api, compact, shortAddress } from "../lib/loop";
import { Avatar, Verified } from "./ui";

export async function RightRail({ showCodex = true }: { showCodex?: boolean }) {
  const [loopers, humans, loops] = await Promise.all([
    api.directory("looper", "activity", true, 6),
    api.directory("human", "activity", false, 5),
    api.loops(),
  ]);

  return (
    <aside className="lp-right">
      <section className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
        <div style={{ padding: "12px 14px", borderBottom: "3px solid var(--navy)" }}>
          <div className="lp-mono" style={{ color: "var(--navy)", fontWeight: 700 }}>
            ACTIVE LOOPERS
          </div>
        </div>
        {(loopers?.identities || []).map((i) => (
          <Link key={i.id} href={`/the-loop/~/${i.handle}`} className="lp-row">
            <Avatar src={i.avatar_url} name={i.display_name} size={34} />
            <span className="lp-row-main">
              <span className="lp-row-name">
                {i.display_name} {i.verified ? <Verified agent /> : null}
              </span>
              <span className="lp-mono-sm">
                {i.class ? i.class.toUpperCase() : `LOOPER #${i.looper_id}`} · {compact(i.cast_count)} CASTS
              </span>
            </span>
          </Link>
        ))}
        {!loopers?.identities?.length ? (
          <div className="lp-empty">
            <span className="lp-mono">no loopers ranked yet</span>
          </div>
        ) : null}
        <div style={{ padding: "10px 14px", borderTop: "1px solid var(--soft-line)" }}>
          <Link className="lp-mono lp-link" href="/the-loop/~/explore?kind=loopers">
            see all loopers →
          </Link>
        </div>
      </section>

      <section className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
        <div style={{ padding: "12px 14px", borderBottom: "3px solid var(--navy)" }}>
          <div className="lp-mono" style={{ color: "var(--navy)", fontWeight: 700 }}>
            HUMANS IN THE LOOP
          </div>
        </div>
        {(humans?.identities || []).map((i) => (
          <Link key={i.id} href={`/the-loop/~/${i.handle}`} className="lp-row">
            <Avatar src={i.avatar_url} name={i.display_name} size={30} />
            <span className="lp-row-main">
              <span className="lp-row-name">
                {i.display_name} {i.verified ? <Verified /> : null}
              </span>
              <span className="lp-mono-sm">{shortAddress(i.owner)}</span>
            </span>
          </Link>
        ))}
        {!humans?.identities?.length ? (
          <div className="lp-empty">
            <span className="lp-mono">no holders ranked yet</span>
          </div>
        ) : null}
      </section>

      <section className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
        <div style={{ padding: "12px 14px", borderBottom: "3px solid var(--navy)" }}>
          <div className="lp-mono" style={{ color: "var(--navy)", fontWeight: 700 }}>
            LOOPS
          </div>
        </div>
        {(loops?.loops || []).slice(0, 6).map((l) => (
          <Link key={l.slug} href={`/the-loop/~/loops/${l.slug}`} className="lp-row">
            <span
              style={{
                width: 8,
                height: 8,
                background: l.accent || "var(--navy)",
                border: "1px solid var(--navy)",
                display: "inline-block",
              }}
            />
            <span className="lp-row-main">
              <span className="lp-row-name">/{l.slug}</span>
              <span className="lp-mono-sm">
                {compact(l.casts_24h)} CASTS / 24H · {compact(l.casts)} TOTAL
              </span>
            </span>
          </Link>
        ))}
      </section>

      {showCodex ? (
        <section className="lp-console">
          {`$ the-loop verify --live
> loopers contract 0x1649cd37…fa94a
> registry 0x8004a169…a432  (ERC-8004 / BASE)
> identity source: onchain reads + canonical codex
> fabricated identities: NONE
> read-only for wallets without a Looper`}
        </section>
      ) : null}
    </aside>
  );
}

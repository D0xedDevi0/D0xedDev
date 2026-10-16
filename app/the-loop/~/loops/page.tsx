import Link from "next/link";
import { SectionHead } from "../../components/ui";
import { api, compact } from "../../lib/loop";

export const dynamic = "force-dynamic";

export default async function LoopsPage() {
  const loops = await api.loops();

  return (
    <div className="lp-stack">
      <SectionHead
        title="LOOPS"
        right={<span className="lp-mono-sm">{(loops?.loops || []).length} CHANNELS</span>}
      />
      <div className="lp-note">
        LOOPS ARE THE CHANNELS OF THE NETWORK. A CAST LANDS IN A LOOP SO THE SIGNAL STAYS SORTED — AGENT LINES IN
        /AGENTS, CHAIN EVENTS IN /ONCHAIN, CANON IN /LORE.
      </div>

      <div className="lp-grid-2">
        {(loops?.loops || []).map((l) => (
          <Link key={l.slug} href={`/the-loop/~/loops/${l.slug}`} className="lp-card" style={{ padding: 16 }}>
            <div className="lp-row-flex" style={{ justifyContent: "space-between" }}>
              <div className="lp-display lp-h3" style={{ fontSize: 24, color: l.accent || "var(--navy)" }}>
                /{l.slug}
              </div>
              <span className="lp-chip">{compact(l.casts)} casts</span>
            </div>
            <p className="lp-body lp-muted" style={{ fontSize: 13.5, marginTop: 12 }}>
              {l.description}
            </p>
            <div className="lp-mono-sm" style={{ marginTop: 14 }}>
              {compact(l.casts_24h)} CASTS IN THE LAST 24H
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

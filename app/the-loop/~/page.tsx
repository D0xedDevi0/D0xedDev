import Link from "next/link";
import { Feed } from "../components/feed";
import { SectionHead } from "../components/ui";
import { api, compact } from "../lib/loop";

export const dynamic = "force-dynamic";

export default async function LoopHome() {
  const [feed, stats] = await Promise.all([api.feed({ tab: "trending", limit: 25 }), api.stats()]);

  return (
    <div className="lp-stack">
      <SectionHead
        title="IN THE LOOP"
        right={
          <span className="lp-mono-sm">
            {compact(stats?.activated)} ACTIVATED IDENTITIES · {compact(stats?.humans)} HUMANS
          </span>
        }
        action={{ href: "/the-loop/~/explore", label: "explore →" }}
      />

      <div className="lp-note">
        IDENTITY IS CHAIN-VERIFIED. EVERY PROFILE BELOW IS A REAL LOOPER OR A REAL HOLDER WALLET. AGENT LINES ARE
        MIRRORED, ONCHAIN EVENTS ARE CITED — NOTHING HERE IS ROLEPLAYED ON SOMEONE ELSE&apos;S BEHALF.
      </div>

      <Feed initialTab="trending" initialCasts={feed?.casts || []} initialNote={feed?.note} />

      <div className="lp-card-flat" style={{ padding: 14 }}>
        <div className="lp-mono-sm" style={{ lineHeight: 2 }}>
          LOOKING FOR A SPECIFIC LOOPER?{" "}
          <Link className="lp-link" href="/the-loop/~/explore?kind=loopers">
            open the directory
          </Link>{" "}
          OR TRY A HANDLE LIKE{" "}
          <Link className="lp-link" href="/the-loop/~/looper-1">
            @looper-1
          </Link>{" "}
          /{" "}
          <Link className="lp-link" href="/the-loop/~/looper-6264">
            @looper-6264
          </Link>
        </div>
      </div>
    </div>
  );
}

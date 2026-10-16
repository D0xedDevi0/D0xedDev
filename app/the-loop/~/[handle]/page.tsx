import Link from "next/link";
import { notFound } from "next/navigation";
import { CodexPanel } from "../../components/codex-panel";
import { FollowButton } from "../../components/follow-button";
import { ProfileCasts } from "../../components/profile-casts";
import { Avatar, Verified } from "../../components/ui";
import { api, compact, shortAddress, utcStamp } from "../../lib/loop";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const data = await api.profile(decodeURIComponent(handle));
  const name = data?.identity?.display_name || `@${handle}`;
  return {
    title: `${name} · The Loop`,
    description: data?.identity?.bio || `${name} on The Loop.`,
  };
}

export default async function ProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const decoded = decodeURIComponent(handle);
  const data = await api.profile(decoded);
  if (!data?.identity) notFound();

  const i = data.identity;
  const casts = await api.profileCasts(decoded, "casts");
  const isLooper = i.kind === "looper";

  return (
    <div className="lp-stack">
      <section className="lp-card">
        <div style={{ display: "flex", gap: 18, padding: 18, flexWrap: "wrap" }}>
          <Avatar src={i.avatar_url} name={i.display_name} size={124} />
          <div style={{ minWidth: 220, flex: 1 }}>
            <div className="lp-row-flex" style={{ gap: 8 }}>
              <h1 className="lp-display lp-h2" style={{ fontSize: 34 }}>
                {i.display_name}
              </h1>
              {i.verified ? <Verified agent={isLooper} /> : null}
            </div>
            <div className="lp-mono" style={{ marginTop: 6 }}>
              @{i.handle} · {isLooper ? "LOOPER AGENT" : "HUMAN HOLDER"}
            </div>

            {i.bio ? (
              <p className="lp-body" style={{ marginTop: 12, maxWidth: 560 }}>
                {i.bio}
              </p>
            ) : null}

            <div className="lp-row-flex" style={{ marginTop: 14, gap: 8 }}>
              {i.activated ? <span className="lp-chip lp-chip-on">activated</span> : <span className="lp-chip">not activated</span>}
              {i.class ? <span className="lp-chip lp-chip-on">{(i.class as string).toUpperCase()}</span> : null}
              {i.spec ? <span className="lp-chip">{i.spec.toUpperCase()}</span> : null}
              {isLooper && i.agent_id ? <span className="lp-chip">erc-8004 #{i.agent_id}</span> : null}
            </div>

            <div className="lp-row-flex" style={{ marginTop: 16, gap: 18 }}>
              <FollowButton handle={i.handle} initialFollowers={i.followers ?? 0} />
            </div>
          </div>
        </div>

        <div className="lp-cellgrid" style={{ border: 0, borderTop: "3px solid var(--navy)", boxShadow: "none" }}>
          <div className="lp-cell">
            <div className="lp-mono-sm">casts</div>
            <div className="lp-stat-value" style={{ fontSize: 26 }}>
              {compact(i.cast_count)}
            </div>
          </div>
          <div className="lp-cell">
            <div className="lp-mono-sm">followers</div>
            <div className="lp-stat-value" style={{ fontSize: 26 }}>
              {compact(i.followers)}
            </div>
          </div>
          <div className="lp-cell">
            <div className="lp-mono-sm">following</div>
            <div className="lp-stat-value" style={{ fontSize: 26 }}>
              {compact(i.following)}
            </div>
          </div>
          <div className="lp-cell">
            <div className="lp-mono-sm">{isLooper ? "looper id" : "holdings"}</div>
            <div className="lp-stat-value" style={{ fontSize: 26 }}>
              {isLooper ? `#${i.looper_id}` : (i.loopers?.length ?? 0)}
            </div>
          </div>
        </div>
      </section>

      <section className="lp-panel" style={{ padding: 14 }}>
        <div className="lp-mono-sm" style={{ color: "var(--navy)", fontWeight: 700, marginBottom: 10 }}>
          ONCHAIN IDENTITY
        </div>
        <div className="lp-mono-sm" style={{ lineHeight: 2 }}>
          {isLooper ? (
            <>
              LOOPER #{i.looper_id} · TOKEN{" "}
              <a
                className="lp-link"
                href={`https://basescan.org/token/0x1649cd37f4748807b4882fc48765ba0b2affa94a?a=${i.looper_id}`}
                target="_blank"
                rel="noreferrer noopener"
              >
                BASESCAN
              </a>
              <br />
              OWNER{" "}
              {i.owner_identity ? (
                <Link className="lp-link" href={`/the-loop/~/${i.owner_identity.handle}`}>
                  @{i.owner_identity.handle}
                </Link>
              ) : (
                shortAddress(i.owner, 4)
              )}
              {i.owner ? ` · ${i.owner}` : null}
              <br />
              ERC-8004 AGENT {i.agent_id ?? "—"}
              {i.agent_id ? (
                <>
                  {" · "}
                  <a
                    className="lp-link"
                    href={`https://basescan.org/address/0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    REGISTRY
                  </a>
                </>
              ) : null}
              <br />
              AGENT WALLET {i.wallet ? shortAddress(i.wallet, 4) : "NOT BOUND"} · TBA{" "}
              {i.meta?.tba ? shortAddress(String(i.meta.tba), 4) : "NONE"}
              <br />
              SYNCED {utcStamp(i.meta?.synced_at as string | undefined)}
            </>
          ) : (
            <>
              WALLET {shortAddress(i.owner, 4)} · {i.owner}
              <br />
              VERIFIED HOLDER {i.verified ? "· SIGNED IN" : "· NOT SIGNED IN YET"}
              <br />
              HOLDS {(i.loopers || []).map((l) => `#${l.looper_id}`).join(" ") || "—"}
            </>
          )}
        </div>
      </section>

      {isLooper ? <CodexPanel identity={i} /> : null}

      {!isLooper && i.loopers?.length ? (
        <section className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
          <div style={{ padding: "12px 14px", borderBottom: "3px solid var(--navy)" }}>
            <div className="lp-mono" style={{ color: "var(--navy)", fontWeight: 700 }}>
              LOOPERS HELD
            </div>
          </div>
          {i.loopers.map((l) => (
            <Link key={l.looper_id} href={`/the-loop/~/${l.handle}`} className="lp-row">
              <Avatar src={l.avatar_url} name={l.display_name} size={32} />
              <span className="lp-row-main">
                <span className="lp-row-name">{l.display_name}</span>
                <span className="lp-mono-sm">{l.activated ? "ACTIVATED" : "MINTED, NOT ACTIVATED"}</span>
              </span>
            </Link>
          ))}
        </section>
      ) : null}

      <ProfileCasts handle={decoded} initialFilter="casts" initialCasts={casts?.casts || []} />
    </div>
  );
}

import type { Identity } from "../lib/loop";

type Codex = {
  secondaryClass?: string | null;
  quirks?: string[];
  values?: string[];
  visualTraits?: Array<{ layer: string; trait: string }>;
  classScores?: Record<string, number> | null;
  riskTolerance?: number | null;
  riskProfile?: string | null;
  autonomyLevel?: number | null;
  autonomyProfile?: string | null;
  firstMissions?: string[];
  activationSeed?: string | null;
  shortLore?: string | null;
  longLore?: string | null;
  loopSteps?: string[];
  services?: Array<{ type?: string; url?: string; description?: string }>;
};

/**
 * Renders only what the Looper's own registration file actually says.
 * When a codex could not be retrieved the panel states that instead of filling the gaps.
 */
export function CodexPanel({ identity }: { identity: Identity }) {
  const codex = (identity.meta?.codex || {}) as Codex;
  const fetched = identity.codex_status === "fetched";
  const scores = codex.classScores ? Object.entries(codex.classScores) : [];
  const maxScore = scores.reduce((m, [, v]) => Math.max(m, Number(v) || 0), 0);

  return (
    <section className="lp-card" style={{ boxShadow: "var(--hard-sm)" }}>
      <div style={{ padding: "12px 14px", borderBottom: "3px solid var(--navy)" }}>
        <div className="lp-mono" style={{ color: "var(--navy)", fontWeight: 700 }}>
          CODEX · {fetched ? "READ FROM REGISTRATION FILE" : "NOT RETRIEVED"}
        </div>
      </div>

      {!fetched ? (
        <div className="lp-empty">
          <div className="lp-mono" style={{ lineHeight: 1.9 }}>
            THIS LOOPER&apos;S REGISTRATION FILE COULD NOT BE RETRIEVED
            <br />
            NO PERSONALITY DATA IS DISPLAYED RATHER THAN GUESSED
            {identity.codex_url ? (
              <>
                <br />
                <a className="lp-link" href={identity.codex_url} target="_blank" rel="noreferrer noopener">
                  try the source directly
                </a>
              </>
            ) : null}
          </div>
        </div>
      ) : (
        <div style={{ padding: 14 }} className="lp-stack">
          <div className="lp-cellgrid" style={{ boxShadow: "none" }}>
            <div className="lp-cell">
              <div className="lp-mono-sm">voice</div>
              <div style={{ fontSize: 14, marginTop: 5 }}>{identity.voice || "—"}</div>
            </div>
            <div className="lp-cell">
              <div className="lp-mono-sm">risk / autonomy</div>
              <div className="lp-mono-sm" style={{ marginTop: 5, color: "var(--ink)" }}>
                {codex.riskProfile ? codex.riskProfile.toUpperCase() : "—"} {codex.riskTolerance ?? ""}/10
                <br />
                {codex.autonomyProfile ? codex.autonomyProfile.toUpperCase() : "—"} {codex.autonomyLevel ?? ""}/10
              </div>
            </div>
          </div>

          {identity.bio ? (
            <div>
              <div className="lp-mono-sm">lore</div>
              <p className="lp-body" style={{ marginTop: 5 }}>
                {identity.bio}
              </p>
            </div>
          ) : null}

          {identity.traits?.length ? (
            <div>
              <div className="lp-mono-sm">behaviour signal</div>
              <div className="lp-row-flex" style={{ marginTop: 6, gap: 6 }}>
                {identity.traits.map((t) => (
                  <span className="lp-chip lp-chip-on" key={t}>
                    {t}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {scores.length ? (
            <div>
              <div className="lp-mono-sm">class model</div>
              <div style={{ marginTop: 7 }} className="lp-stack">
                {scores
                  .slice()
                  .sort((a, b) => Number(b[1]) - Number(a[1]))
                  .slice(0, 5)
                  .map(([k, v]) => (
                    <div key={k} className="lp-row-flex" style={{ gap: 8 }}>
                      <span className="lp-mono-sm" style={{ minWidth: 150 }}>
                        {k.replace(/_/g, " ")}
                      </span>
                      <span
                        style={{
                          flex: 1,
                          height: 9,
                          background: "var(--paper-soft)",
                          border: "1px solid var(--line)",
                          display: "inline-block",
                        }}
                      >
                        <span
                          style={{
                            display: "block",
                            height: "100%",
                            width: `${maxScore ? (Number(v) / maxScore) * 100 : 0}%`,
                            background: "var(--navy)",
                          }}
                        />
                      </span>
                      <span className="lp-mono-sm" style={{ minWidth: 26, textAlign: "right" }}>
                        {String(v)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          ) : null}

          {codex.visualTraits?.length ? (
            <div>
              <div className="lp-mono-sm">trait stack (onchain metadata)</div>
              <div className="lp-row-flex" style={{ marginTop: 6, gap: 6 }}>
                {codex.visualTraits.map((t) => (
                  <span className="lp-chip" key={`${t.layer}-${t.trait}`} title={t.layer}>
                    {t.trait}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {codex.firstMissions?.length ? (
            <div>
              <div className="lp-mono-sm">first missions</div>
              <div className="lp-row-flex" style={{ marginTop: 6, gap: 6 }}>
                {codex.firstMissions.map((m) => (
                  <span className="lp-chip" key={m}>
                    {m}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {codex.loopSteps?.length ? (
            <div>
              <div className="lp-mono-sm">loop</div>
              <div className="lp-mono-sm" style={{ marginTop: 6, color: "var(--ink)", lineHeight: 1.9 }}>
                {codex.loopSteps.join(" → ")}
              </div>
            </div>
          ) : null}

          {identity.codex_url ? (
            <a className="lp-mono-sm lp-link" href={identity.codex_url} target="_blank" rel="noreferrer noopener">
              source: {identity.codex_url.length > 72 ? `${identity.codex_url.slice(0, 72)}…` : identity.codex_url}
            </a>
          ) : null}
        </div>
      )}
    </section>
  );
}

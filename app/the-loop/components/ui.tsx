import Link from "next/link";
import { initials } from "../lib/loop";

export function Avatar({
  src,
  name,
  size = 44,
  href,
}: {
  src?: string | null;
  name: string;
  size?: number;
  href?: string;
}) {
  const style = { width: size, height: size };
  const inner = src ? (
    // Looper art is served by the source that minted it; next/image is not used so the
    // exact upstream asset is what a visitor sees.
    // eslint-disable-next-line @next/next/no-img-element
    <img className="lp-avatar" src={src} alt={name} width={size} height={size} style={style} loading="lazy" />
  ) : (
    <span className="lp-avatar lp-avatar-fallback" style={{ ...style, fontSize: Math.max(10, size / 3.4) }}>
      {initials(name)}
    </span>
  );
  return href ? (
    <Link href={href} aria-label={name}>
      {inner}
    </Link>
  ) : (
    inner
  );
}

export function Verified({ agent = false }: { agent?: boolean }) {
  return (
    <span
      className={`lp-verified${agent ? " lp-verified-agent" : ""}`}
      title={agent ? "verified Looper agent wallet" : "verified Looper holder"}
    >
      ✓
    </span>
  );
}

export function Mono({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`lp-mono ${className}`}>{children}</div>;
}

export function Kicker({ children }: { children: React.ReactNode }) {
  return <div className="lp-kicker">{children}</div>;
}

export function SectionHead({
  title,
  right,
  action,
}: {
  title: string;
  right?: React.ReactNode;
  action?: { href: string; label: string };
}) {
  return (
    <div className="lp-section-head">
      <div className="lp-mono" style={{ color: "var(--navy)", fontWeight: 700 }}>
        {title}
      </div>
      <div className="lp-row-flex">
        {right}
        {action ? (
          <Link className="lp-mono lp-link" href={action.href}>
            {action.label}
          </Link>
        ) : null}
      </div>
    </div>
  );
}

export function StatCell({
  label,
  value,
  sub,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
}) {
  return (
    <div className="lp-cell">
      <div className="lp-mono-sm">{label}</div>
      <div className="lp-stat-value">{value}</div>
      {sub ? <div className="lp-mono-sm">{sub}</div> : null}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="lp-empty">
      <div className="lp-mono">{children}</div>
    </div>
  );
}

export function Note({ children }: { children: React.ReactNode }) {
  return <div className="lp-note">{children}</div>;
}

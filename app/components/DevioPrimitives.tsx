import Link from "next/link";
import type { ReactNode } from "react";

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

type PanelTone = "default" | "hot" | "danger" | "success" | "subtle";

const panelTone: Record<PanelTone, string> = {
  default:
    "border-base-blue/24 bg-[radial-gradient(circle_at_top_left,rgba(0,82,255,0.18),transparent_36%),linear-gradient(135deg,rgba(255,255,255,0.055),rgba(255,255,255,0.018))] shadow-[0_0_70px_rgba(0,82,255,0.13)]",
  hot: "border-amber-300/45 bg-[radial-gradient(circle_at_top_left,rgba(251,191,36,0.26),transparent_34%),linear-gradient(135deg,rgba(245,158,11,0.14),rgba(255,255,255,0.025))] shadow-[0_0_90px_rgba(251,191,36,0.18)]",
  danger:
    "border-red-400/35 bg-[radial-gradient(circle_at_top_left,rgba(248,113,113,0.18),transparent_36%),rgba(255,255,255,0.025)] shadow-[0_0_60px_rgba(248,113,113,0.11)]",
  success:
    "border-emerald-400/30 bg-[radial-gradient(circle_at_top_left,rgba(52,211,153,0.16),transparent_36%),rgba(255,255,255,0.025)] shadow-[0_0_60px_rgba(52,211,153,0.1)]",
  subtle: "border-white/10 bg-white/[0.032] shadow-[0_0_45px_rgba(0,0,0,0.25)]",
};

export function DevioPanel({
  children,
  className,
  tone = "default",
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  tone?: PanelTone;
  as?: "div" | "section" | "article";
}) {
  return (
    <Tag
      className={cx(
        "relative overflow-hidden rounded-[2rem] border p-6 backdrop-blur-xl",
        panelTone[tone],
        className,
      )}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-base-blue/80 to-transparent" />
      <div className="pointer-events-none absolute right-[-12%] top-[-35%] h-64 w-64 rounded-full bg-base-blue/15 blur-3xl" />
      <div className="relative">{children}</div>
    </Tag>
  );
}

export function DevioEyebrow({
  children,
  className,
  dot = true,
  dotTone = "blue",
}: {
  children: ReactNode;
  className?: string;
  dot?: boolean;
  dotTone?: "blue" | "green" | "orange" | "red" | "cyan";
}) {
  const dotClass = {
    blue: "bg-base-blue shadow-[0_0_10px_rgba(0,82,255,0.9)]",
    green: "bg-emerald-300 shadow-[0_0_10px_rgba(52,211,153,0.9)]",
    orange: "bg-orange-300 shadow-[0_0_10px_rgba(251,146,60,0.9)]",
    red: "bg-red-300 shadow-[0_0_10px_rgba(248,113,113,0.9)]",
    cyan: "bg-cyan-blue shadow-[0_0_10px_rgba(0,212,255,0.9)]",
  }[dotTone];

  return (
    <div
      className={cx(
        "inline-flex items-center gap-2 rounded-full border border-base-blue/35 bg-base-blue/10 px-3 py-1.5 text-[11px] font-black uppercase tracking-[0.22em] text-base-blue-light",
        className,
      )}
    >
      {dot && <span className={cx("h-1.5 w-1.5 rounded-full", dotClass)} />}
      {children}
    </div>
  );
}

export function DevioSectionHeader({
  eyebrow,
  title,
  copy,
  align = "left",
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  copy?: ReactNode;
  align?: "left" | "center";
  className?: string;
}) {
  return (
    <div className={cx(align === "center" && "text-center", className)}>
      {eyebrow && (
        <p className="mb-3 text-[11px] font-black uppercase tracking-[0.24em] text-white/35">
          {eyebrow}
        </p>
      )}
      <h2 className="text-4xl font-black tracking-[-0.045em] text-white [font-family:var(--font-display)] md:text-6xl">
        {title}
      </h2>
      {copy && (
        <p
          className={cx(
            "mt-4 text-lg leading-8 text-white/58",
            align === "center" && "mx-auto max-w-3xl",
          )}
        >
          {copy}
        </p>
      )}
    </div>
  );
}

export function DevioMetricCard({
  label,
  value,
  detail,
  hot,
  tone = "blue",
  className,
}: {
  label: string;
  value: string | number;
  detail?: string;
  hot?: boolean;
  tone?: "blue" | "green" | "orange" | "red" | "cyan";
  className?: string;
}) {
  const toneClass = {
    blue: "from-base-blue/90 via-base-blue/40 text-base-blue-light",
    green: "from-emerald-300/90 via-emerald-300/40 text-emerald-200",
    orange: "from-orange-300/90 via-orange-300/40 text-orange-200",
    red: "from-red-300/90 via-red-300/40 text-red-200",
    cyan: "from-cyan-blue/90 via-cyan-blue/40 text-cyan-blue",
  }[tone];

  return (
    <div
      className={cx(
        "group relative overflow-hidden rounded-2xl border p-5 transition duration-300",
        hot
          ? "border-base-blue/55 bg-base-blue/[0.105] shadow-[0_0_48px_rgba(0,82,255,0.18)]"
          : "border-white/10 bg-white/[0.035] hover:border-base-blue/35 hover:bg-base-blue/[0.055]",
        className,
      )}
    >
      <div
        className={cx(
          "absolute inset-x-0 top-0 h-px bg-gradient-to-r to-transparent",
          toneClass,
        )}
      />
      <p className="text-xs uppercase tracking-[0.24em] text-white/40">
        {label}
      </p>
      <p className="mt-3 text-3xl font-black tracking-[-0.04em] text-white">
        {value}
      </p>
      {detail && (
        <p className="mt-2 text-sm leading-5 text-white/45">{detail}</p>
      )}
    </div>
  );
}

export function DevioStatusPill({
  active,
  label,
  tone,
  className,
}: {
  active: boolean;
  label: string;
  tone?: "blue" | "green" | "orange" | "red";
  className?: string;
}) {
  const resolvedTone = tone ?? (active ? "green" : "red");
  const palette = {
    blue: "border-base-blue/40 bg-base-blue/10 text-base-blue-light",
    green: "border-emerald-400/40 bg-emerald-400/10 text-emerald-300",
    orange: "border-orange-400/40 bg-orange-400/10 text-orange-200",
    red: "border-red-400/40 bg-red-400/10 text-red-300",
  }[resolvedTone];
  const dot = {
    blue: "bg-base-blue",
    green: "bg-emerald-300",
    orange: "bg-orange-300",
    red: "bg-red-300",
  }[resolvedTone];

  return (
    <span
      className={cx(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-black uppercase tracking-[0.16em]",
        palette,
        className,
      )}
    >
      <span
        className={cx("h-2 w-2 rounded-full", dot, active && "animate-pulse")}
      />
      {label}
    </span>
  );
}

export function DevioAction({
  children,
  href,
  onClick,
  disabled,
  variant = "primary",
  className,
  magnetic = false,
}: {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  className?: string;
  magnetic?: boolean;
}) {
  const classes = cx(
    "tap-scale devio-action inline-flex items-center justify-center rounded-xl px-5 py-3 text-sm font-black uppercase tracking-[0.16em] no-underline transition disabled:cursor-not-allowed disabled:opacity-50",
    variant === "primary" &&
      "border border-base-blue bg-gradient-base text-white shadow-[0_0_30px_rgba(0,82,255,0.34)] hover:scale-[1.01]",
    variant === "secondary" &&
      "border border-base-blue/35 bg-base-blue/10 text-base-blue-light hover:bg-base-blue/20",
    variant === "ghost" &&
      "border border-white/10 bg-white/[0.035] text-white/72 hover:border-base-blue/35 hover:text-white",
    variant === "danger" &&
      "border border-red-400/35 bg-red-400/10 text-red-200 hover:bg-red-400/18",
    className,
  );

  if (href) {
    return (
      <Link
        href={href}
        className={classes}
        data-magnetic-target={magnetic ? true : undefined}
        data-premium-intensity={
          magnetic ? (variant === "primary" ? "strong" : "soft") : undefined
        }
      >
        {children}
      </Link>
    );
  }

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={classes}
      data-magnetic-target={magnetic ? true : undefined}
      data-premium-intensity={
        magnetic ? (variant === "primary" ? "strong" : "soft") : undefined
      }
    >
      {children}
    </button>
  );
}

export function DevioLiveGuardrailBanner({
  dryRun,
  liveEnabled,
  className,
}: {
  dryRun?: boolean;
  liveEnabled?: boolean;
  className?: string;
}) {
  const locked = dryRun !== false && !liveEnabled;
  return (
    <DevioPanel
      tone={locked ? "success" : "danger"}
      className={cx("rounded-2xl p-4", className)}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <DevioEyebrow
            dotTone={locked ? "green" : "red"}
            className={
              locked
                ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
                : "border-red-400/30 bg-red-400/10 text-red-200"
            }
          >
            {locked ? "guardrail locked" : "live mode attention"}
          </DevioEyebrow>
          <p className="mt-3 text-sm leading-6 text-white/62">
            {locked
              ? "Dry-run remains enforced. Human review receipts can move; live X writes stay blocked until explicit admin approval."
              : "Live mode signals detected. Verify credentials, approvals, and kill-switch state before any outbound action."}
          </p>
        </div>
        <div className="font-terminal text-xs uppercase tracking-[0.18em] text-white/40">
          social/live={liveEnabled ? "true" : "false"} · dry_run=
          {dryRun === false ? "false" : "true"}
        </div>
      </div>
    </DevioPanel>
  );
}

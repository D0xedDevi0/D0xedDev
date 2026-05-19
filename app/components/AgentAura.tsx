export type AgentAuraTone = "blue" | "green" | "orange" | "red";

type AgentAuraModule = {
  label: "BASE" | "SOCIAL" | "INTEL" | "TRADING";
  detail: string;
  className: string;
};

const modules: AgentAuraModule[] = [
  {
    label: "BASE",
    detail: "8453",
    className: "left-1/2 top-[7%] -translate-x-1/2",
  },
  {
    label: "SOCIAL",
    detail: "LISTEN",
    className: "right-[3%] top-1/2 -translate-y-1/2",
  },
  {
    label: "INTEL",
    detail: "x402",
    className: "bottom-[8%] left-1/2 -translate-x-1/2",
  },
  {
    label: "TRADING",
    detail: "PAPER",
    className: "left-[3%] top-1/2 -translate-y-1/2",
  },
];

const toneLabel: Record<AgentAuraTone, string> = {
  blue: "syncing signal",
  green: "online signal",
  orange: "dry-run signal",
  red: "risk signal",
};

export default function AgentAura({ tone = "blue" }: { tone?: AgentAuraTone }) {
  return (
    <div
      data-agent-aura
      data-tone={tone}
      className={`agent-aura agent-aura--${tone}`}
      aria-label="D0xedDev Agent Aura"
      role="img"
    >
      <div className="agent-aura__halo" />
      <div className="agent-aura__ring agent-aura__ring--outer" />
      <div className="agent-aura__ring agent-aura__ring--inner" />

      <svg
        className="agent-aura__topology"
        viewBox="0 0 100 100"
        aria-hidden="true"
        focusable="false"
      >
        <line x1="50" y1="50" x2="50" y2="14" />
        <line x1="50" y1="50" x2="86" y2="50" />
        <line x1="50" y1="50" x2="50" y2="86" />
        <line x1="50" y1="50" x2="14" y2="50" />
        <circle cx="50" cy="50" r="8" />
        <circle cx="50" cy="14" r="2.2" />
        <circle cx="86" cy="50" r="2.2" />
        <circle cx="50" cy="86" r="2.2" />
        <circle cx="14" cy="50" r="2.2" />
      </svg>

      <div className="agent-aura__core">
        <span className="agent-aura__core-kicker">AGENT AURA</span>
        <span className="agent-aura__core-name">D0xed Dev</span>
        <span className="agent-aura__core-status">{toneLabel[tone]}</span>
      </div>

      {modules.map((module) => (
        <div
          key={module.label}
          className={`agent-aura__module ${module.className}`}
        >
          <span>{module.label}</span>
          <strong>{module.detail}</strong>
        </div>
      ))}
    </div>
  );
}

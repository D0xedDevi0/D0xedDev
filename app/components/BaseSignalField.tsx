import type { CSSProperties } from "react";

const signalLabels = [
  { label: "8453", className: "left-[8%] top-[20%]" },
  { label: "SOCIAL", className: "left-[21%] top-[68%]" },
  { label: "x402", className: "left-[39%] top-[18%]" },
  { label: "RISK", className: "left-[56%] top-[74%]" },
  { label: "PAPER SAFE", className: "left-[70%] top-[27%]" },
  { label: "SYNC", className: "left-[84%] top-[60%]" },
  { label: "BASE", className: "left-[5%] top-[82%]" },
  { label: "AGENT", className: "left-[91%] top-[16%]" },
] as const;

export default function BaseSignalField() {
  return (
    <div className="base-signal-field" aria-hidden="true">
      <div className="base-signal-field__grid" />
      <div className="base-signal-field__beam base-signal-field__beam--one" />
      <div className="base-signal-field__beam base-signal-field__beam--two" />
      {signalLabels.map((item, index) => (
        <span
          key={item.label}
          className={`base-signal-field__label ${item.className}`}
          style={{ "--signal-delay": `${index * 0.42}s` } as CSSProperties}
        >
          {item.label}
        </span>
      ))}
    </div>
  );
}

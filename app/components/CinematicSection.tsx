"use client";

import type { ReactNode } from "react";

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

type CinematicSectionTone = "blue" | "cyan" | "violet" | "green" | "quiet";

type CinematicSectionProps = {
  eyebrow?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  className?: string;
  tone?: CinematicSectionTone;
  dataAttributes?: Record<string, string | boolean | number>;
};

export default function CinematicSection({
  eyebrow,
  title,
  subtitle,
  children,
  className,
  tone = "blue",
  dataAttributes,
}: CinematicSectionProps) {
  return (
    <section
      {...dataAttributes}
      className={cx(
        "cinematic-section",
        `cinematic-section--${tone}`,
        className,
      )}
      data-cinematic-section={tone}
    >
      <div className="cinematic-noise" aria-hidden="true" />
      <div
        className="cinematic-depth-orb cinematic-depth-orb--primary"
        aria-hidden="true"
      />
      <div
        className="cinematic-depth-orb cinematic-depth-orb--secondary"
        aria-hidden="true"
      />
      <div className="cinematic-section__frame">
        {(eyebrow || title || subtitle) && (
          <div className="cinematic-section__header">
            {eyebrow ? (
              <p className="cinematic-section__eyebrow">{eyebrow}</p>
            ) : null}
            {title ? (
              <h2 className="cinematic-section__title">{title}</h2>
            ) : null}
            {subtitle ? (
              <p className="cinematic-section__subtitle">{subtitle}</p>
            ) : null}
          </div>
        )}
        <div className="cinematic-section__body">{children}</div>
      </div>
    </section>
  );
}

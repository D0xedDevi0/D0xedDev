"use client";

import Link from "next/link";
import type { ReactNode } from "react";

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

type CommandBentoCardProps = {
  label: string;
  title: ReactNode;
  description: ReactNode;
  metric?: string;
  status?: string;
  href?: string;
  children?: ReactNode;
  className?: string;
};

function CardContent({
  label,
  title,
  description,
  metric,
  status,
  children,
}: Omit<CommandBentoCardProps, "href" | "className">) {
  return (
    <>
      <div className="command-bento-card__scan" aria-hidden="true" />
      <div className="command-bento-card__topline">
        <span className="command-bento-card__label">{label}</span>
        {status ? (
          <span className="command-bento-card__status">
            <span
              className="command-bento-card__status-dot"
              aria-hidden="true"
            />
            {status}
          </span>
        ) : null}
      </div>
      <div className="command-bento-card__content">
        <h3 className="command-bento-card__title">{title}</h3>
        <p className="command-bento-card__description">{description}</p>
      </div>
      {(metric || children) && (
        <div className="command-bento-card__footer">
          {metric ? (
            <span className="command-bento-card__metric">{metric}</span>
          ) : null}
          {children}
        </div>
      )}
    </>
  );
}

export default function CommandBentoCard({
  label,
  title,
  description,
  metric,
  status,
  href,
  children,
  className,
}: CommandBentoCardProps) {
  const classes = cx("command-bento-card", className);
  const content = (
    <CardContent
      label={label}
      title={title}
      description={description}
      metric={metric}
      status={status}
    >
      {children}
    </CardContent>
  );

  if (href) {
    return (
      <Link
        className={classes}
        href={href}
        data-command-bento-card={label}
        data-magnetic-target
        data-premium-intensity="soft"
      >
        {content}
      </Link>
    );
  }

  return (
    <article className={classes} data-command-bento-card={label}>
      {content}
    </article>
  );
}

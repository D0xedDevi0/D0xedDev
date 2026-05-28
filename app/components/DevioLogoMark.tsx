import Image from "next/image";
import { LOGO_URL } from "@/app/lib/constants";

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

type DevioLogoVariant = "nav" | "hero" | "page" | "compact";

function renderLabel(label: string) {
  if (label === "D0xed Dev") {
    return (
      <>
        D0xed <span>Dev</span>
      </>
    );
  }
  return label;
}

export default function DevioLogoMark({
  variant = "nav",
  label = "D0xed Dev",
  subtitle,
  alt = "D0xedDev logo",
  priority = false,
  className,
}: {
  variant?: DevioLogoVariant;
  label?: string;
  subtitle?: string;
  alt?: string;
  priority?: boolean;
  className?: string;
}) {
  const size = { nav: 48, hero: 72, page: 64, compact: 36 }[variant];

  return (
    <span
      data-devio-logo-mark={variant}
      className={cx(
        "devio-logo-mark",
        `devio-logo-mark--${variant}`,
        className,
      )}
      aria-label={label}
    >
      <span className="devio-logo-mark__image-wrap" aria-hidden="true">
        <Image
          src={LOGO_URL}
          width={size}
          height={size}
          unoptimized
          priority={priority}
          loading={priority ? "eager" : "lazy"}
          className="devio-logo-mark__image"
          alt={alt}
        />
        <span className="devio-logo-mark__glint" />
      </span>
      <span className="devio-logo-mark__copy">
        <span className="devio-logo-mark__label">{renderLabel(label)}</span>
        {subtitle && (
          <span className="devio-logo-mark__subtitle">{subtitle}</span>
        )}
      </span>
    </span>
  );
}

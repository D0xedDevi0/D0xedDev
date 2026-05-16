import Link from "next/link";

interface FeatureCardProps {
  icon: string;
  title: string;
  description: string;
  href?: string;
}

export default function FeatureCard({
  icon,
  title,
  description,
  href,
}: FeatureCardProps) {
  const content = (
    <div className="group relative h-full overflow-hidden rounded-3xl border border-white/[0.08] bg-[radial-gradient(circle_at_top_left,rgba(0,82,255,0.13),transparent_34%),rgba(255,255,255,0.025)] p-10 transition-all duration-300 hover:-translate-y-1 hover:border-base-blue/55 hover:bg-base-blue/[0.055] hover:shadow-[0_0_60px_rgba(0,82,255,0.16)]">
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-base-blue/70 to-transparent opacity-0 transition group-hover:opacity-100" />
      <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-base-blue/20 bg-base-blue/10 text-3xl shadow-[0_0_30px_rgba(0,82,255,0.12)]">
        {icon}
      </div>
      <h3 className="mb-3 text-2xl font-black tracking-[-0.03em] text-white [font-family:var(--font-display)]">
        {title}
      </h3>
      <p className="text-[15px] leading-relaxed text-white/60">{description}</p>
      {href && (
        <p className="mt-6 text-xs font-black uppercase tracking-[0.18em] text-base-blue-light">
          Open lane →
        </p>
      )}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="no-underline">
        {content}
      </Link>
    );
  }

  return content;
}

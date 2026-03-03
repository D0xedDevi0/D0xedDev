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
    <div className="bg-white/[0.02] border border-white/[0.08] p-10 rounded-3xl transition-all duration-300 hover:bg-white/5 hover:border-blue-500/50 h-full">
      <div className="text-4xl mb-6">{icon}</div>
      <h3 className="text-2xl font-extrabold mb-3">{title}</h3>
      <p className="text-[15px] text-white/60 leading-relaxed">{description}</p>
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

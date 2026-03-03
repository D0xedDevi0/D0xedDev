interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  emoji?: string;
  centered?: boolean;
}

export default function SectionHeader({
  title,
  subtitle,
  emoji,
  centered = false,
}: SectionHeaderProps) {
  return (
    <div className={`mb-8 ${centered ? "text-center" : ""}`}>
      <h2 className="text-2xl md:text-3xl font-bold mb-2">
        {emoji && <span className="mr-2">{emoji}</span>}
        {title}
      </h2>
      {subtitle && (
        <p className="text-gray-400 text-sm md:text-base">{subtitle}</p>
      )}
    </div>
  );
}

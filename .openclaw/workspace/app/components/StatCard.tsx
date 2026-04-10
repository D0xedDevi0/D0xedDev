interface StatCardProps {
  label: string;
  value: string | number;
  emoji?: string;
  borderColor?: string;
  textColor?: string;
}

export default function StatCard({
  label,
  value,
  emoji,
  borderColor = "border-gray-800",
  textColor = "text-white",
}: StatCardProps) {
  return (
    <div
      className={`bg-black/50 border ${borderColor} rounded-xl p-5 text-center hover:opacity-90 transition`}
    >
      {emoji && <p className="text-2xl mb-2">{emoji}</p>}
      <p className={`text-2xl font-bold ${textColor} break-all`}>{value}</p>
      <p className="text-gray-500 text-xs uppercase tracking-wide mt-1">
        {label}
      </p>
    </div>
  );
}

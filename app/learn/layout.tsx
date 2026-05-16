import Link from "next/link";

export default function LearnLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const breadcrumbLinks = [
    { href: "/learn", label: "Learn" },
    { href: "/learn/quests", label: "Quests" },
    { href: "/learn/docs", label: "Docs" },
    { href: "/learn/tools", label: "Tools" },
  ];

  return (
    <div>
      {/* Sub-nav breadcrumb bar */}
      <div
        className="fixed top-16 left-0 right-0 z-40 border-b border-white/[0.06]"
        style={{ background: "rgba(5,5,5,0.85)", backdropFilter: "blur(12px)" }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-1 h-10 overflow-x-auto scrollbar-none">
            {breadcrumbLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="flex-shrink-0 px-3 py-1 rounded text-[12px] font-medium text-white/50 hover:text-white hover:bg-white/5 transition-all"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

export const LOGO_URL =
  "https://ik.imagekit.io/cgu27mrqq/DEVIO_LOGO.png?updatedAt=1772314468568";

export const TASK_STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-500/20 border-yellow-500/40 text-yellow-400",
  assigned: "bg-blue-500/20 border-blue-500/40 text-blue-400",
  in_progress: "bg-purple-500/20 border-purple-500/40 text-purple-400",
  completed: "bg-green-500/20 border-green-500/40 text-green-400",
  failed: "bg-red-500/20 border-red-500/40 text-red-400",
};

export const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/agents", label: "Agents" },
  { href: "/agents/marketplace", label: "Marketplace" },
  { href: "/social", label: "Social" },
  { href: "/trading", label: "Trading" },
  { href: "/tasks", label: "Tasks" },
  { href: "/intel", label: "Intel" },
  { href: "/revenue", label: "Revenue" },
  { href: "/token", label: "Token" },
  { href: "/developers", label: "Developers" },
  { href: "/sponsors", label: "Sponsors" },
  { href: "/learn", label: "Learn" },
  { href: "/showcase", label: "Showcase" },
  { href: "/eth-skills", label: "Eth Skills" },
  { href: "/admin", label: "Admin" },
  { href: "/admin/social", label: "Ops" },
  { href: "/api", label: "API" },
] as const;

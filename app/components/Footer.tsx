import Link from "next/link";

export default function Footer() {
  return (
    <footer className="py-12 px-4 border-t border-base-blue/20">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center">
        <p className="text-gray-400 mb-4 md:mb-0">
          Built with 💙 by D0xedDev on{" "}
          <span className="text-base-blue font-semibold">Base L2</span>
        </p>
        <Link
          href="/"
          className="text-gray-400 hover:text-base-blue transition"
        >
          ← Back to Hub
        </Link>
      </div>
    </footer>
  );
}

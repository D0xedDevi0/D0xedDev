"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import WalletConnect from "./WalletConnect";
import { NAV_LINKS, LOGO_URL } from "@/app/lib/constants";

const PFP_URL =
  "https://ik.imagekit.io/cgu27mrqq/Deviomain.jpg?updatedAt=1770821710217";

interface NavBarProps {
  /** @deprecated Active page is now detected automatically via usePathname(). */
  activePage?: string;
}

export default function NavBar({ activePage: _activePage }: NavBarProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  };

  return (
    <nav
      className="fixed top-0 w-full z-50"
      style={{
        background: "rgba(5,5,5,0.72)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        borderBottom: "1px solid rgba(255,255,255,0.07)",
        boxShadow: "0 1px 0 rgba(0,82,255,0.08)",
      }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Brand — Logo left */}
          <Link href="/" className="flex items-center space-x-2.5">
            <Image
              src={LOGO_URL}
              alt="D0xedDev Logo"
              width={32}
              height={32}
              unoptimized
              className="rounded-lg"
            />
            <span className="text-[15px] font-bold text-white tracking-[-0.02em]">
              D0xed<span className="text-base-blue">Dev</span>
            </span>
          </Link>

          {/* Desktop nav — center links + wallet */}
          <div className="hidden md:flex items-center gap-1">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`px-3 py-1.5 rounded-lg text-[13px] font-medium transition-all duration-150 ${
                  isActive(link.href)
                    ? "text-base-blue bg-base-blue/10"
                    : "text-white/60 hover:text-white hover:bg-white/5"
                }`}
              >
                {link.label}
              </Link>
            ))}
          </div>

          {/* Right — wallet + pulsing PFP ring */}
          <div className="hidden md:flex items-center gap-4">
            <WalletConnect />
            {/* Pulsing PFP ring */}
            <div className="ring-pulse rounded-full overflow-hidden w-8 h-8 border-2 border-base-blue shrink-0">
              <Image
                src={PFP_URL}
                alt="D0xedDev"
                width={32}
                height={32}
                unoptimized
                loading="lazy"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Mobile: wallet + hamburger */}
          <div className="flex md:hidden items-center gap-3">
            <WalletConnect />
            <button
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Toggle menu"
              className="text-white/60 hover:text-white transition p-1"
            >
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                {menuOpen ? (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                ) : (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 6h16M4 12h16M4 18h16"
                  />
                )}
              </svg>
            </button>
          </div>
        </div>

        {/* Mobile dropdown */}
        {menuOpen && (
          <div
            className="md:hidden py-3 flex flex-col space-y-1 pb-4"
            style={{ borderTop: "1px solid rgba(255,255,255,0.07)" }}
          >
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className={`px-3 py-2 rounded-lg text-[13px] font-medium transition ${
                  isActive(link.href)
                    ? "text-base-blue bg-base-blue/10"
                    : "text-white/60 hover:text-white hover:bg-white/5"
                }`}
              >
                {link.label}
              </Link>
            ))}
          </div>
        )}
      </div>
    </nav>
  );
}

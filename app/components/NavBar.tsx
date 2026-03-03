"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import WalletConnect from "./WalletConnect";
import { NAV_LINKS, LOGO_URL } from "@/app/lib/constants";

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
    <nav className="fixed top-0 w-full bg-black/50 backdrop-blur-md z-50 border-b border-base-blue/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Brand */}
          <Link href="/" className="flex items-center space-x-2">
            <Image
              src={LOGO_URL}
              alt="D0xedDev Logo"
              width={32}
              height={32}
              unoptimized
              className="rounded-lg"
            />
            <h1 className="text-xl font-bold bg-gradient-base bg-clip-text text-transparent">
              D0xedDev Agent Hub
            </h1>
          </Link>

          {/* Desktop nav */}
          <div className="hidden md:flex items-center space-x-6">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={
                  isActive(link.href)
                    ? "text-base-blue font-semibold"
                    : "text-gray-300 hover:text-base-blue transition"
                }
              >
                {link.label}
              </Link>
            ))}
            <WalletConnect />
          </div>

          {/* Mobile: wallet + hamburger */}
          <div className="flex md:hidden items-center gap-3">
            <WalletConnect />
            <button
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Toggle menu"
              className="text-gray-300 hover:text-white transition p-1"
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
          <div className="md:hidden border-t border-base-blue/20 py-3 flex flex-col space-y-2 pb-4">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className={
                  isActive(link.href)
                    ? "text-base-blue font-semibold px-2 py-1"
                    : "text-gray-300 hover:text-base-blue transition px-2 py-1"
                }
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


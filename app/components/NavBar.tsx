"use client";

import Link from "next/link";
import Image from "next/image";
import WalletConnect from "./WalletConnect";
import { NAV_LINKS, LOGO_URL } from "@/app/lib/constants";

interface NavBarProps {
  activePage?: string;
}

export default function NavBar({ activePage }: NavBarProps) {
  return (
    <nav className="fixed top-0 w-full bg-black/50 backdrop-blur-md z-50 border-b border-base-blue/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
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
          <div className="flex items-center space-x-6">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={
                  activePage === link.label.toLowerCase()
                    ? "text-base-blue font-semibold"
                    : "text-gray-300 hover:text-base-blue transition"
                }
              >
                {link.label}
              </Link>
            ))}
            <WalletConnect />
          </div>
        </div>
      </div>
    </nav>
  );
}

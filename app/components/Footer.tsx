"use client";

import { useState } from "react";
import Link from "next/link";

import {
  NEW_DEVIO_ADDRESS,
  OLD_DEVIO_ADDRESS,
  RH_DEVIO_ADDRESS,
  DEVIO_BASE_LOGO,
} from "@/app/lib/devio-registry";

// Canonical Base identity only. No unchecked build-time env override.
const DEVIO_CONTRACT = NEW_DEVIO_ADDRESS;

const FOOTER_LINKS = [
  { href: "https://d0xeddev.com", label: "d0xeddev.com", external: true },
  { href: "/sponsors", label: "Based Sponsorships", external: false },
  { href: "https://x.com/D0xedDevi0", label: "Twitter / X", external: true },
  {
    href: "https://github.com/D0xedDevi0",
    label: "GitHub",
    external: true,
  },
  { href: "https://clawn.ch", label: "clawn.ch", external: true },
];

const FOOTER_MEDIA_LINKS = [
  {
    href: "https://www.tiktok.com/@d0xeddev?_r=1&_t=ZT-96juhZcpiPe",
    label: "TikTok",
  },
  { href: "https://suno.com/@d0xeddev", label: "Suno" },
  {
    href: "https://youtube.com/@d0xeddev?si=1X22UVTDIwgPaq7w",
    label: "YouTube",
  },
];

export default function Footer() {
  const [copied, setCopied] = useState(false);

  const copyContract = () => {
    navigator.clipboard.writeText(DEVIO_CONTRACT).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <footer className="py-12 px-4 border-t border-base-blue/20 bg-black">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top row: links */}
        <div className="flex flex-wrap gap-4 justify-center md:justify-start">
          {FOOTER_LINKS.map(({ href, label, external }) =>
            external ? (
              <a
                key={href}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-gray-400 text-sm hover:text-base-blue transition"
              >
                {label}
              </a>
            ) : (
              <Link
                key={href}
                href={href}
                className="text-gray-400 text-sm hover:text-base-blue transition"
              >
                {label}
              </Link>
            ),
          )}
        </div>

        <div
          aria-label="D0xedDev media channels"
          className="flex flex-wrap justify-center gap-3 md:justify-start"
        >
          {FOOTER_MEDIA_LINKS.map(({ href, label }) => (
            <a
              key={href}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-white/55 transition hover:border-base-blue/60 hover:bg-base-blue/10 hover:text-white font-doto"
            >
              {label}
            </a>
          ))}
        </div>

        {/* Contract address */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
          <span className="text-gray-600">$DEVIO contract:</span>
          <code className="font-mono text-gray-400">{DEVIO_CONTRACT}</code>
          <button
            onClick={copyContract}
            className="px-2 py-0.5 rounded border border-gray-700 hover:border-base-blue text-gray-400 hover:text-white transition text-[10px]"
          >
            {copied ? "✓ Copied" : "Copy"}
          </button>
        </div>

        <div className="rounded-xl border border-base-blue/20 bg-base-blue/5 px-4 py-3 text-xs text-white/65">
          Open to screened Based sponsorships and community allocations. Review
          is not endorsement.
        </div>

        {/* Bottom row: tagline + copyright */}
        <div className="flex flex-col md:flex-row justify-between items-center gap-2 pt-2 border-t border-white/5">
          <p className="text-gray-600 text-xs">
            Powered by x402 · Built on{" "}
            <span className="text-base-blue font-semibold">Base</span>
          </p>
          <p className="text-gray-600 text-xs">
            © {new Date().getFullYear()} D0xedDev. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}

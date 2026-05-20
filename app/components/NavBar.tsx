"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import WalletConnect from "./WalletConnect";
import { NAV_LINKS, LOGO_URL } from "@/app/lib/constants";

const PFP_URL =
  "https://ik.imagekit.io/cgu27mrqq/Deviomain.jpg?updatedAt=1770821710217";

const TOP_LINKS = NAV_LINKS.filter((link) =>
  ["/", "/social", "/trading", "/intel", "/admin"].includes(link.href),
);

type NavLink = (typeof NAV_LINKS)[number];

interface NavBarProps {
  /** @deprecated Active page is now detected automatically via usePathname(). */
  activePage?: string;
}

export default function NavBar({ activePage: _activePage }: NavBarProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  };

  const menuGroups = useMemo(() => {
    const groups = new Map<NavLink["group"], NavLink[]>();
    for (const link of NAV_LINKS) {
      const links = groups.get(link.group) ?? [];
      groups.set(link.group, [...links, link]);
    }
    return Array.from(groups.entries());
  }, []);

  const filteredMenuGroups = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return menuGroups;

    return menuGroups
      .map(([group, links]) => {
        const filteredLinks = links.filter((link) =>
          [link.label, link.href, link.group, link.blurb]
            .join(" ")
            .toLowerCase()
            .includes(query),
        );
        return [group, filteredLinks] as const;
      })
      .filter(([, links]) => links.length > 0);
  }, [menuGroups, searchQuery]);

  useEffect(() => {
    if (!menuOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    <nav className="fixed top-0 z-50 w-full border-b border-cyan-300/10 bg-[#03050c]/82 shadow-[0_1px_0_rgba(0,212,255,0.12),0_18px_80px_rgba(0,82,255,0.12)] backdrop-blur-2xl">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex min-h-[76px] items-center justify-between gap-4">
          {/* Brand — bigger logo + custom digital D0xed Dev title */}
          <Link
            href="/"
            className="group flex min-w-0 items-center gap-3 rounded-2xl py-2 pr-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70"
          >
            <span className="relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-2xl border border-cyan-300/35 bg-cyan-300/8 shadow-[0_0_34px_rgba(0,212,255,0.22)]">
              <Image
                src={LOGO_URL}
                alt="D0xedDev Logo"
                width={48}
                height={48}
                unoptimized
                priority
                className="h-12 w-12 object-cover"
              />
              <span className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/20 via-transparent to-base-blue/20" />
            </span>
            <span className="flex min-w-0 flex-col leading-none">
              <span className="d0xed-brand-title text-[22px] sm:text-2xl">
                D0xed <span>Dev</span>
              </span>
              <span className="mt-1 hidden text-[10px] font-semibold uppercase tracking-[0.32em] text-cyan-100/70 sm:block">
                builder cockpit
              </span>
            </span>
          </Link>

          {/* Desktop nav — concise links + custom command dropdown */}
          <div className="hidden items-center gap-2 lg:flex">
            {TOP_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-full px-3.5 py-2 text-sm font-semibold transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/60 ${
                  isActive(link.href)
                    ? "bg-cyan-300/12 text-cyan-50 shadow-[inset_0_0_0_1px_rgba(103,232,249,0.22)]"
                    : "text-slate-200/78 hover:bg-white/6 hover:text-white"
                }`}
              >
                {link.label}
              </Link>
            ))}
          </div>

          <div ref={menuRef} className="flex items-center gap-3">
            <div className="hidden md:block">
              <WalletConnect />
            </div>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-haspopup="dialog"
              aria-label="Open D0xedDev command menu"
              className="group inline-flex min-h-11 items-center gap-2 rounded-full border border-cyan-300/20 bg-white/[0.035] px-4 py-2 text-sm font-bold text-cyan-50 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.03)] transition hover:border-cyan-300/45 hover:bg-cyan-300/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70"
            >
              <span className="hidden sm:inline">Command menu</span>
              <span className="sm:hidden">Menu</span>
              <svg
                aria-hidden="true"
                className={`h-4 w-4 text-cyan-200 transition-transform ${menuOpen ? "rotate-180" : ""}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="m6 9 6 6 6-6"
                />
              </svg>
            </button>

            {/* Pulsing PFP ring */}
            <div className="hidden h-10 w-10 shrink-0 overflow-hidden rounded-full border border-cyan-300/50 shadow-[0_0_24px_rgba(0,212,255,0.22)] xl:block">
              <Image
                src={PFP_URL}
                alt="D0xedDev"
                width={40}
                height={40}
                unoptimized
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>

            {menuOpen && (
              <div
                role="dialog"
                aria-labelledby="d0xed-command-menu-title"
                aria-describedby="d0xed-command-menu-description"
                className="command-menu-chrome fixed left-3 right-3 top-[82px] max-h-[calc(100vh-100px)] transform-gpu animate-[commandMenuIn_180ms_cubic-bezier(0.22,1,0.36,1)] overflow-y-auto rounded-[2rem] border border-cyan-300/18 bg-[#050914]/96 p-3 text-left shadow-[0_24px_90px_rgba(0,0,0,0.72),0_0_70px_rgba(0,212,255,0.18)] backdrop-blur-2xl supports-[backdrop-filter:blur(0)]:bg-[rgba(5,9,20,0.88)] sm:left-auto sm:right-4 sm:top-[88px] sm:w-[min(calc(100vw-2rem),760px)] sm:max-h-[min(720px,calc(100vh-116px))] lg:right-[max(1rem,calc((100vw-80rem)/2+1rem))]"
              >
                <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-white/8 bg-white/[0.035] px-4 py-3">
                  <div>
                    <p
                      id="d0xed-command-menu-title"
                      className="text-sm font-bold text-white"
                    >
                      Navigate D0xedDev
                    </p>
                    <p
                      id="d0xed-command-menu-description"
                      className="text-xs text-cyan-100/72"
                    >
                      Crisp app routes, grouped for builder flow.
                    </p>
                  </div>
                  <span className="rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.22em] text-cyan-100">
                    Base
                  </span>
                </div>
                <label className="mb-3 block">
                  <span className="sr-only">Search routes</span>
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Search routes, docs, ops…"
                    className="w-full rounded-2xl border border-cyan-300/18 bg-black/35 px-4 py-3 text-sm font-semibold text-cyan-50 placeholder-cyan-100/42 outline-none transition focus:border-cyan-300/60 focus:ring-2 focus:ring-cyan-300/15"
                  />
                </label>
                <div className="grid gap-3 md:grid-cols-4">
                  {filteredMenuGroups.map(([group, links]) => (
                    <div
                      key={group}
                      className="rounded-2xl border border-white/7 bg-black/22 p-2"
                    >
                      <p className="px-2 pb-2 pt-1 text-[11px] font-black uppercase tracking-[0.24em] text-cyan-200/80">
                        {group}
                      </p>
                      <div className="space-y-1">
                        {links.map((link) => (
                          <Link
                            key={link.href}
                            href={link.href}
                            onClick={() => {
                              setMenuOpen(false);
                              setSearchQuery("");
                            }}
                            className={`block rounded-xl px-3 py-2.5 transition ${
                              isActive(link.href)
                                ? "bg-cyan-300/13 text-white ring-1 ring-cyan-300/22"
                                : "text-slate-100/88 hover:bg-white/7 hover:text-white"
                            }`}
                          >
                            <span className="block text-sm font-bold">
                              {link.label}
                            </span>
                            <span className="mt-0.5 block text-[11px] leading-snug text-cyan-100/62">
                              {link.blurb}
                            </span>
                            <span className="mt-1 inline-flex rounded-full border border-cyan-300/12 bg-cyan-300/7 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-100/70">
                              {link.proof}
                            </span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                {filteredMenuGroups.length === 0 && (
                  <p className="rounded-2xl border border-cyan-300/14 bg-cyan-300/6 px-4 py-3 text-sm text-cyan-100/72">
                    No route matches yet. Try Social, Trading, Admin, Docs, or
                    Token.
                  </p>
                )}
                <div className="mt-3 md:hidden">
                  <WalletConnect />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}

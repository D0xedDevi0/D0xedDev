"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import DevioLogoMark from "./DevioLogoMark";
import WalletConnect from "./WalletConnect";
import { NAV_DEMOTED_GROUPS, NAV_LINKS } from "@/app/lib/constants";

const PFP_URL =
  "https://ik.imagekit.io/cgu27mrqq/Deviomain.jpg?updatedAt=1770821710217";

const TOP_LINKS = NAV_LINKS.filter((link) =>
  ["/", "/social", "/trading", "/intel", "/paraswarm", "/revenue"].includes(link.href),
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
  const buttonWrapRef = useRef<HTMLDivElement>(null);
  const menuPanelRef = useRef<HTMLDivElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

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

    searchRef.current?.focus();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      const clickedPanel = menuPanelRef.current?.contains(target);
      const clickedTrigger = buttonWrapRef.current?.contains(target);
      if (!clickedPanel && !clickedTrigger) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuTriggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const commandMenu = menuOpen ? (
    <div
      id="d0xed-command-menu"
      ref={menuPanelRef}
      role="dialog"
      aria-labelledby="d0xed-command-menu-title"
      aria-describedby="d0xed-command-menu-description"
      className="command-menu-chrome fixed left-3 right-3 top-[82px] z-[60] max-h-[min(72vh,calc(100dvh-96px))] transform-gpu motion-safe:animate-[commandMenuIn_180ms_cubic-bezier(0.22,1,0.36,1)] overscroll-contain overflow-y-auto rounded-[1.35rem] border border-cyan-300/18 bg-[#050914]/96 p-2 text-left shadow-[0_24px_90px_rgba(0,0,0,0.72),0_0_70px_rgba(0,212,255,0.18)] backdrop-blur-2xl supports-[backdrop-filter:blur(0)]:bg-[rgba(5,9,20,0.88)] sm:left-auto sm:right-4 sm:top-[88px] sm:w-[min(calc(100vw-2rem),760px)] sm:max-h-[min(720px,calc(100vh-116px))] sm:rounded-[2rem] sm:p-3 lg:right-[max(1rem,calc((100vw-80rem)/2+1rem))]"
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
        <span className="rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.22em] text-cyan-100 font-doto">
          Base
        </span>
      </div>

      <label className="mb-3 block">
        <span className="sr-only">Search routes</span>
        <input
          ref={searchRef}
          type="search"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Search routes, docs, ops…"
          className="w-full rounded-2xl border border-cyan-300/18 bg-black/35 px-4 py-3 text-sm font-semibold text-cyan-50 placeholder-cyan-100/42 outline-none transition focus:border-cyan-300/60 focus:ring-2 focus:ring-cyan-300/15"
        />
      </label>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
        {filteredMenuGroups.map(([group, links]) => {
          const isDemoted = (NAV_DEMOTED_GROUPS as readonly string[]).includes(group);
          return (
            <div
              key={group}
              className={`rounded-2xl border p-1.5 sm:p-2 ${
                isDemoted
                  ? "border-white/5 bg-black/14 opacity-80"
                  : "border-white/7 bg-black/22"
              }`}
            >
              <p
                className={`px-2 pb-1 pt-1 text-[10px] font-black uppercase tracking-[0.18em] sm:pb-2 sm:text-[11px] sm:tracking-[0.24em] font-doto ${
                  isDemoted ? "text-white/35" : "text-cyan-200/80"
                }`}
              >
                {group}
                {isDemoted && (
                  <span className="ml-1.5 font-semibold tracking-[0.08em] text-white/25">
                    · operator
                  </span>
                )}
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
                    className={`block rounded-xl px-2.5 py-2 transition sm:px-3 sm:py-2.5 ${
                      isActive(link.href)
                        ? "bg-cyan-300/13 text-white ring-1 ring-cyan-300/22"
                        : isDemoted
                          ? "text-slate-100/66 hover:bg-white/5 hover:text-white"
                          : "text-slate-100/88 hover:bg-white/7 hover:text-white"
                    }`}
                  >
                    <span className="block text-[13px] font-bold leading-tight sm:text-sm">
                      {link.label}
                    </span>
                    <span className="mt-0.5 hidden text-[11px] leading-snug text-cyan-100/62 sm:block">
                      {link.blurb}
                    </span>
                    <span className="mt-1 hidden rounded-full border border-cyan-300/12 bg-cyan-300/7 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-100/70 sm:inline-flex">
                      {link.proof}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {filteredMenuGroups.length === 0 && (
        <p className="rounded-2xl border border-cyan-300/14 bg-cyan-300/6 px-4 py-3 text-sm text-cyan-100/72">
          No route matches yet. Try Social, Trading, Admin, Docs, or Token.
        </p>
      )}

      <p className="mt-3 px-1 text-[11px] leading-5 text-white/28">
        Operator tools (admin, social ops) stay reachable under Ops — de-emphasized,
        not removed.
      </p>

      <div className="mt-3 md:hidden">
        <WalletConnect />
      </div>
    </div>
  ) : null;

  return (
    <>
      <nav className="fixed top-0 z-50 w-full border-b border-cyan-300/10 bg-[#03050c]/82 shadow-[0_1px_0_rgba(0,212,255,0.12),0_18px_80px_rgba(0,82,255,0.12)] backdrop-blur-2xl">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex min-h-[76px] items-center justify-between gap-4">
            <Link
              href="/"
              className="group flex min-w-0 items-center gap-3 rounded-2xl py-2 pr-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70"
            >
              <DevioLogoMark
                variant="nav"
                subtitle="builder cockpit"
                priority
              />
            </Link>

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

            <div ref={buttonWrapRef} className="flex items-center gap-3">
              <div className="hidden md:block">
                <WalletConnect />
              </div>
              <button
                ref={menuTriggerRef}
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-controls="d0xed-command-menu"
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
            </div>
          </div>
        </div>
      </nav>
      {commandMenu}
    </>
  );
}

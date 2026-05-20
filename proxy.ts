import { type NextRequest, NextResponse } from "next/server";

const ADMIN_HOST = "admin.d0xeddev.com";

function isPreservedAdminPath(pathname: string): boolean {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    /\.[a-zA-Z0-9]{2,8}$/.test(pathname)
  );
}

function getAdminHostname(request: NextRequest): string {
  const headerHost =
    request.headers.get("x-forwarded-host") ??
    request.headers.get("x-original-host") ??
    request.headers.get("host") ??
    request.nextUrl.hostname;

  const hostname = (headerHost.split(",", 1)[0] ?? "").trim().toLowerCase();
  return hostname.split(":", 1)[0];
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const adminHostname = getAdminHostname(request);

  if (adminHostname === ADMIN_HOST && !isPreservedAdminPath(pathname)) {
    return NextResponse.rewrite(new URL("/admin", request.url));
  }

  return NextResponse.next();
}

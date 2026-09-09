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
    // Redirect instead of internally rewriting: behind TLS-terminating nginx,
    // request.url uses https while Next listens on plain HTTP :3000. An
    // internal rewrite therefore produces an https://localhost:3000 target
    // and fails with EPROTO.
    return NextResponse.redirect(new URL("/admin", request.url));
  }

  return NextResponse.next();
}

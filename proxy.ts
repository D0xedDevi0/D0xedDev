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

export function proxy(request: NextRequest) {
  const { hostname, pathname } = request.nextUrl;

  if (hostname === ADMIN_HOST && !isPreservedAdminPath(pathname)) {
    return NextResponse.rewrite(new URL("/admin", request.url));
  }

  return NextResponse.next();
}

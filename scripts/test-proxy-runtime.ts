import { strict as assert } from "node:assert";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";

const ADMIN = "admin.d0xeddev.com";

function request(
  url: string,
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(url, { headers });
}

function run(url: string, headers: Record<string, string> = {}) {
  const response = proxy(request(url, headers));
  return {
    status: response.status,
    location: response.headers.get("location"),
    isRedirect: response.status >= 300 && response.status < 400,
  };
}

// --- redirect: admin host + non-preserved paths must 307 to /admin ---------

for (const [label, path] of [
  ["root", "/"],
  ["unknown path", "/foo"],
  ["deep unknown path", "/some/deep/route"],
] as const) {
  const result = run(`https://${ADMIN}${path}`, {
    "x-forwarded-host": ADMIN,
  });
  assert.equal(
    result.status,
    307,
    `${label} on admin host should redirect with a 307 temporary redirect`,
  );
  assert.equal(
    result.location,
    `https://${ADMIN}/admin`,
    `${label} on admin host should land on the dashboard root, not the public homepage`,
  );
}

// Redirect must drop query/params so the dashboard always loads clean.
{
  const result = run(`https://${ADMIN}/foo?bar=baz&x=1`, {
    "x-forwarded-host": ADMIN,
  });
  assert.equal(result.status, 307, "query strings should not prevent redirect");
  assert.equal(
    result.location,
    `https://${ADMIN}/admin`,
    "redirect target must be a clean /admin with no propagated query string",
  );
}

// --- preservation: admin host + protected paths pass straight through -------

for (const [label, path] of [
  ["admin root", "/admin"],
  ["nested admin", "/admin/settings"],
  ["api", "/api/health"],
  ["next asset", "/_next/static/css/app.css"],
  ["favicon", "/favicon.ico"],
  ["robots", "/robots.txt"],
  ["sitemap", "/sitemap.xml"],
  ["static file", "/images/logo.png"],
] as const) {
  const result = run(`https://${ADMIN}${path}`, {
    "x-forwarded-host": ADMIN,
  });
  assert.equal(
    result.status,
    200,
    `${label} on admin host must pass through unchanged (no redirect)`,
  );
  assert.equal(
    result.location,
    null,
    `${label} on admin host must not emit a redirect location`,
  );
}

// --- non-admin host: never redirect the public site into the dashboard ------

for (const [label, url] of [
  ["apex", "https://d0xeddev.com/foo"],
  ["www", "https://www.d0xeddev.com/foo"],
  ["unknown public host", "https://evil.example.com/foo"],
] as const) {
  const result = run(url, { host: new URL(url).host });
  assert.equal(
    result.status,
    200,
    `${label} must pass through without redirect; only the admin subdomain may reach the dashboard`,
  );
  assert.equal(result.location, null, `${label} must not emit a redirect location`);
}

// --- host resolution: forwarded headers must resolve admin behind proxies ----

// request.nextUrl.hostname differs behind TLS-terminating nginx (localhost:3000),
// so forwarded/original/host headers are the authority for identifying admin.
{
  const result = run("http://localhost:3000/foo", { host: ADMIN });
  assert.equal(result.status, 307, "the `host` header must resolve admin behind a proxy");
  assert.equal(
    result.location,
    "http://localhost:3000/admin",
    "redirect reuses request.url's origin; the forwarded host does not replace localhost",
  );
}

{
  const result = run("https://localhost:3000/foo", {
    "x-original-host": ADMIN,
    host: "evil.example.com",
  });
  assert.equal(
    result.status,
    307,
    "x-original-host must take precedence over host when both are present",
  );
}

for (const [label, hostHeader] of [
  ["port-stripped", `${ADMIN}:443`],
  ["case/whitespace", `  ${ADMIN.toUpperCase()} `],
  ["comma list (first wins)", `${ADMIN}, other.example.com`],
] as const) {
  const result = run("https://localhost:3000/foo", {
    "x-forwarded-host": hostHeader,
  });
  assert.equal(
    result.status,
    307,
    `x-forwarded-host should resolve admin when ${label}`,
  );
}

console.log("proxy runtime behavior checks passed");

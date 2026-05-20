const LOCAL_X402_API_BASE = "http://127.0.0.1:4020";

function trimTrailingSlashes(value: string): string {
  return value.replace(/\/+$/, "");
}

function firstConfiguredUrl(...values: Array<string | undefined>): string | null {
  for (const value of values) {
    const normalized = value?.trim();
    if (normalized) return trimTrailingSlashes(normalized);
  }
  return null;
}

/**
 * Resolve the server-to-server x402 API origin used by Next.js route handlers.
 *
 * Public domains such as api.d0xeddev.com may terminate at the same Next.js
 * runtime behind nginx. Inheriting browser-facing API origins from route
 * handlers can turn backend fetches into self-calls or TLS-dependent public
 * requests. Only honor the server-only override; otherwise use localhost for
 * the self-hosted app/x402 plane.
 */
export function getX402ApiBase(): string {
  return firstConfiguredUrl(process.env.X402_SERVER_URL) ?? LOCAL_X402_API_BASE;
}

export function getX402HealthUrl(): string {
  return `${getX402ApiBase()}/health`;
}

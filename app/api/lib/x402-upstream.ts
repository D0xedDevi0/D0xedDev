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
 * runtime behind nginx. Falling back to that host from a route handler can turn
 * a backend fetch into a self-call and make x402 appear unreachable. Prefer the
 * server-only env var when provided, then compatibility public env vars, and use
 * localhost as the safe production default for the self-hosted app/x402 plane.
 */
export function getX402ApiBase(): string {
  return (
    firstConfiguredUrl(
      process.env.X402_SERVER_URL,
      process.env.NEXT_PUBLIC_X402_SERVER_URL,
      process.env.NEXT_PUBLIC_API_URL,
    ) ?? LOCAL_X402_API_BASE
  );
}

export function getX402HealthUrl(): string {
  return `${getX402ApiBase()}/health`;
}

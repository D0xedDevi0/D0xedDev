/**
 * CORS middleware for the D0xedDev x402 API server.
 *
 * Allowed origins are configured via the CORS_ALLOWED_ORIGINS environment variable
 * (comma-separated list). Defaults to localhost and the production frontend.
 */

const DEFAULT_ORIGINS = [
  'http://localhost:3000',
  'https://d0xeddev.com',
  'https://www.d0xeddev.com',
];

const allowedOrigins = new Set(
  process.env.CORS_ALLOWED_ORIGINS
    ? process.env.CORS_ALLOWED_ORIGINS.split(',').map((o) => o.trim())
    : DEFAULT_ORIGINS,
);

export function corsMiddleware(req, res, next) {
  const origin = req.headers.origin;

  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Payment, X-Payment-Response');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Max-Age', '86400');
  }

  // Handle preflight
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  next();
}

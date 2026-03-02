const rateLimitWindows = new Map();

export function checkRateLimit(ip, maxRequests = 20, windowMs = 60000) {
  const now = Date.now();
  const cutoff = now - windowMs;
  const hits = (rateLimitWindows.get(ip) || []).filter((t) => t > cutoff);
  if (hits.length >= maxRequests) return false;
  hits.push(now);
  rateLimitWindows.set(ip, hits);
  return true;
}

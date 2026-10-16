export function makeLimiter({ max, windowMs }) {
  const buckets = new Map();
  return (key, now = Date.now()) => {
    if (buckets.size > 10000) {
      for (const [k,v] of buckets) if (v.until <= now) buckets.delete(k);
      if (buckets.size > 10000 && !buckets.has(key)) return false;
    }
    let bucket = buckets.get(key);
    if (!bucket || bucket.until <= now) {
      bucket = { until: now + windowMs, count: 0 };
      buckets.set(key, bucket);
    }
    return ++bucket.count <= max;
  };
}

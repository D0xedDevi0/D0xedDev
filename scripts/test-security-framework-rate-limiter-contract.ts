import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const packageJson = JSON.parse(readFileSync('package.json', 'utf8')) as {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};
const rateLimiterSource = readFileSync(
  'skills/security-framework/scripts/rate-limiter.ts',
  'utf8',
);
const securitySkillDoc = readFileSync('skills/security-framework/SKILL.md', 'utf8');

assert(
  packageJson.dependencies?.ioredis || packageJson.devDependencies?.ioredis,
  'security-framework RedisRateLimitStore must declare ioredis as a direct dependency when REDIS_URL enables Redis mode',
);

assert.doesNotThrow(
  () => require.resolve('ioredis', { paths: [process.cwd()] }),
  'ioredis must resolve from the workspace root for lazy RedisRateLimitStore imports',
);

assert(
  !rateLimiterSource.includes('Using Redis store (${url})'),
  'rate-limiter must not log raw Redis URLs because they may contain credentials',
);

assert(
  rateLimiterSource.includes('Redis rate-limit store unavailable. Install ioredis'),
  'rate-limiter should emit an actionable Redis dependency/connectivity error',
);

assert(
  !securitySkillDoc.includes('TODO:** Replace the in-memory store with Redis'),
  'security-framework docs must not claim Redis is still a TODO after RedisRateLimitStore landed',
);

assert(
  securitySkillDoc.includes('RedisRateLimitStore') && securitySkillDoc.includes('REDIS_URL'),
  'security-framework docs must document RedisRateLimitStore and REDIS_URL production mode',
);

console.log('✅ security framework rate-limiter contract passed');

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  formatBoundedRuntimeDuration,
  resolveBoundedRuntimeMs,
} from '../skills/social-engine/scripts/social-engine.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const socialEnginePath = join(repoRoot, 'skills/social-engine/scripts/social-engine.ts');
const socialEngine = readFileSync(socialEnginePath, 'utf8');

assert.equal(resolveBoundedRuntimeMs({}), null, 'bounded runtime must be opt-in');
assert.equal(
  resolveBoundedRuntimeMs({ SOCIAL_MAX_RUNTIME_MINUTES: '12' }),
  12 * 60 * 1000,
  'minute-based bound should resolve to milliseconds',
);
assert.equal(
  resolveBoundedRuntimeMs({ SOCIAL_MAX_RUNTIME_SECONDS: '45' }),
  45 * 1000,
  'second-based bound should resolve to milliseconds',
);
assert.equal(
  resolveBoundedRuntimeMs({ SOCIAL_MAX_RUNTIME_MS: '1500' }),
  1500,
  'millisecond-based bound should resolve directly',
);
assert.equal(
  resolveBoundedRuntimeMs({ SOCIAL_MAX_RUNTIME_MINUTES: '0' }),
  null,
  'zero minute bound should be treated as disabled',
);
assert.equal(
  resolveBoundedRuntimeMs({ SOCIAL_MAX_RUNTIME_MINUTES: '-1' }),
  null,
  'negative minute bound should be treated as disabled',
);
assert.equal(
  resolveBoundedRuntimeMs({ SOCIAL_MAX_RUNTIME_MINUTES: 'not-a-number' }),
  null,
  'invalid minute bound should be treated as disabled',
);
assert.equal(
  resolveBoundedRuntimeMs({ SOCIAL_MAX_RUNTIME_MS: '60000', SOCIAL_MAX_RUNTIME_SECONDS: '5' }),
  60000,
  'explicit millisecond bound should take precedence over seconds',
);
assert.equal(formatBoundedRuntimeDuration(90_000), '90 second(s)');
assert.equal(formatBoundedRuntimeDuration(2 * 60 * 60 * 1000), '120 minute(s)');

assert.ok(
  socialEngine.includes('SOCIAL_MAX_RUNTIME_MS') &&
    socialEngine.includes('SOCIAL_MAX_RUNTIME_SECONDS') &&
    socialEngine.includes('SOCIAL_MAX_RUNTIME_MINUTES'),
  'social engine must document all bounded-runtime env gates',
);
assert.ok(
  socialEngine.includes('process.exit(0)'),
  'bounded-runtime stop must terminate the process instead of only logging',
);
assert.ok(
  socialEngine.includes('recordLiveWindowReceipt(\'bounded_runtime_reached\'') &&
    socialEngine.includes('recordLiveWindowReceipt(\'started\''),
  'bounded runtime guard should persist start and self-stop receipts',
);
assert.ok(
  socialEngine.includes('live-window-receipts.json'),
  'bounded runtime guard should persist live-window receipts to the social data directory',
);
assert.ok(
  socialEngine.includes('Bounded runtime reached'),
  'bounded-runtime stop should emit a clear private log marker',
);

console.log('social bounded runtime checks passed');

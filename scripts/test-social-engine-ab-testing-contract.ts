import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const abTestingSource = readFileSync('skills/social-engine/scripts/ab-testing.ts', 'utf8');
const schedulerSource = readFileSync('skills/social-engine/scripts/scheduler.ts', 'utf8');

assert(
  abTestingSource.includes('testId'),
  'A/B content variants must include a shared testId so A and B results can be paired',
);

assert(
  /selectVariant[\s\S]*testId/.test(abTestingSource),
  'selectVariant should accept or create a testId instead of returning only an orphaned variant id',
);

assert(
  /recordVariantResult[\s\S]*testId/.test(abTestingSource),
  'recordVariantResult should persist testId with every variant result',
);

assert(
  !abTestingSource.includes('current record format does not provide a shared test identifier'),
  'A/B summary must no longer declare paired wins impossible once testId is persisted',
);

assert(
  schedulerSource.includes('SOCIAL_AB_TEST_ENABLED'),
  'scheduler must keep A/B generation behind an explicit SOCIAL_AB_TEST_ENABLED gate',
);

assert(
  schedulerSource.includes('selectVariant'),
  'scheduler must call selectVariant when A/B is enabled so ab-testing is no longer orphaned',
);

assert(
  schedulerSource.includes('abTest'),
  'posted tweet log entries must persist abTest metadata for later engagement pairing',
);

console.log('✅ social-engine A/B testing contract passed');

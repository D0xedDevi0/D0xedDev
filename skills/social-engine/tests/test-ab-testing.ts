import assert from 'node:assert/strict';
import { selectVariant } from '../scripts/ab-testing.js';
import { maybeSelectABVariant } from '../scripts/scheduler.js';
import type { GeneratedContent } from '../scripts/content-generator.js';

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
    console.log(`  ✅  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌  ${name}`);
    console.error(`       ${(err as Error).message}`);
    failed++;
  }
}

function makeContent(): GeneratedContent {
  return {
    text: 'Base builders shipping useful agent rails daily. 🟦',
    style: 'alpha',
    topic: 'Base AI agents',
    generatedAt: '2026-05-30T12:00:00.000Z',
    promptContext: 'test context',
  };
}

async function main(): Promise<void> {
  console.log('\n🧪  Social Engine A/B tests\n');

  await test('selectVariant attaches caller-provided paired testId', () => {
    process.env.SOCIAL_AB_TEST_RATIO = '1';
    const selected = selectVariant('A text', 'B text', 'alpha', {
      testId: 'paired-test-1',
      random: () => 0,
    });
    delete process.env.SOCIAL_AB_TEST_RATIO;

    assert.equal(selected.testId, 'paired-test-1');
    assert.equal(selected.variant, 'A');
    assert.equal(selected.text, 'A text');
    assert.ok(selected.id.length > 0);
  });

  await test('maybeSelectABVariant is inert unless explicitly enabled', () => {
    const original = makeContent();
    const result = maybeSelectABVariant(original, { enabled: false });
    assert.equal(result.content.text, original.text);
    assert.equal(result.variant, undefined);
  });

  await test('maybeSelectABVariant selects and returns metadata when enabled', () => {
    const result = maybeSelectABVariant(makeContent(), {
      enabled: true,
      testId: 'scheduler-test-1',
      random: () => 0.99,
    });
    assert.ok(result.variant, 'variant metadata should be returned');
    assert.equal(result.variant?.testId, 'scheduler-test-1');
    assert.equal(result.variant?.variant, 'B');
    assert.equal(result.content.text, result.variant?.text);
    assert.notEqual(result.content.text, 'Base builders shipping useful agent rails daily. 🟦');
  });

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Test runner failed:', err);
  process.exit(1);
});

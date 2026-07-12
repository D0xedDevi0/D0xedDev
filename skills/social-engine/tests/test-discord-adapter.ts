import assert from 'node:assert/strict';
import {
  DiscordAdapter,
  resolveDiscordRuntimeConfig,
} from '../scripts/discord-adapter.js';

let passed = 0;
let failed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  try { await fn(); console.log(`  ✅  ${name}`); passed += 1; }
  catch (error) { console.error(`  ❌  ${name}`); console.error(error); failed += 1; }
}

console.log('\n🧪  Discord adapter tests\n');

await test('runtime config is dry-run by default and resolves aliases', () => {
  const config = resolveDiscordRuntimeConfig({
    DISCORD_BOT_TOKEN: 'token',
    DISCORD_SERVER_ID: 'guild',
    DISCORD_CHANNEL_ID: 'channel',
  });
  assert.equal(config.dryRun, true);
  assert.equal(config.configured, true);
  assert.equal(config.guildId, 'guild');
  assert.equal(config.channelId, 'channel');
});

await test('sendMessage dry-run causes no network side effect', async () => {
  let calls = 0;
  const adapter = new DiscordAdapter({
    env: {
      DISCORD_BOT_TOKEN: 'token',
      DISCORD_SERVER_ID: 'guild',
      DISCORD_CHANNEL_ID: 'channel',
      BASED_NUKEM_DISCORD_DRY_RUN: 'true',
    },
    fetcher: async () => { calls += 1; throw new Error('must not call network'); },
  });
  const result = await adapter.sendMessage('hello builders');
  assert.equal(result.dryRun, true);
  assert.equal(result.ok, true);
  assert.equal(calls, 0);
});

await test('live send is blocked without the shared approval gate', async () => {
  const previous = process.env.SOCIAL_LIVE_POSTING_APPROVED;
  delete process.env.SOCIAL_LIVE_POSTING_APPROVED;
  const adapter = new DiscordAdapter({
    env: {
      DISCORD_BOT_TOKEN: 'token',
      DISCORD_CHANNEL_ID: 'channel',
      BASED_NUKEM_DISCORD_DRY_RUN: 'false',
    },
    fetcher: async () => new Response('{}', { status: 200 }),
  });
  await assert.rejects(() => adapter.sendMessage('hello'), /Live social write is locked/);
  if (previous === undefined) delete process.env.SOCIAL_LIVE_POSTING_APPROVED;
  else process.env.SOCIAL_LIVE_POSTING_APPROVED = previous;
});

await test('live send posts only to configured channel after approval', async () => {
  const previous = process.env.SOCIAL_LIVE_POSTING_APPROVED;
  process.env.SOCIAL_LIVE_POSTING_APPROVED = 'APPROVE EXECUTION';
  let requestUrl = '';
  let requestBody = '';
  const adapter = new DiscordAdapter({
    env: {
      DISCORD_BOT_TOKEN: 'token',
      DISCORD_CHANNEL_ID: '123',
      BASED_NUKEM_DISCORD_DRY_RUN: 'false',
    },
    fetcher: async (input, init) => {
      requestUrl = String(input);
      requestBody = String(init?.body ?? '');
      return new Response(JSON.stringify({ id: '456' }), { status: 200 });
    },
  });
  const result = await adapter.sendMessage('D0xedDev is an AI co-creator.');
  assert.equal(result.ok, true);
  assert.equal(result.messageId, '456');
  assert.match(requestUrl, /channels\/123\/messages$/);
  const payload = JSON.parse(requestBody);
  assert.equal(payload.content, 'D0xedDev is an AI co-creator.');
  assert.deepEqual(payload.allowed_mentions, { parse: [] });
  if (previous === undefined) delete process.env.SOCIAL_LIVE_POSTING_APPROVED;
  else process.env.SOCIAL_LIVE_POSTING_APPROVED = previous;
});

console.log(`\n  ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);

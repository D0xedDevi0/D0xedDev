import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = (name) => readFile(new URL(`../${name}`, import.meta.url), 'utf8');

test('only the exact task count handler runs before the payment gate', async () => {
  const server = await source('devio-x402-server/index.js');
  const gate = server.indexOf('app.use(createEscrowMiddleware(x402PaymentMiddleware))');
  const count = server.indexOf("app.get('/api/tasks/count', getTaskCount)");
  const tasks = server.indexOf("app.use('/api', taskRoutes)");
  assert.ok(count >= 0 && count < gate && tasks > gate);
  const payments = await source('devio-x402-server/middleware/x402-payment.js');
  assert.match(payments, /'GET \/api\/tasks\/\:id'/);
  assert.match(payments, /'GET \/api\/tasks'/);
});

test('public discovery no longer advertises a nonexistent Architect API', async () => {
  assert.doesNotMatch(await source('public/llms.txt'), /\/api\/architect\b/);
});

test('Not So Based route exposes only a GET handler', async () => {
  const route = await source('app/api/nukem-list/route.ts');
  assert.match(route, /export async function GET\(/);
  assert.doesNotMatch(route, /export (?:async function|const) (?:POST|PUT|PATCH|DELETE)\b/);
});


test('social cockpit labels unconfirmed receipt data as a preview', async () => {
  const page = await source('app/social/page.tsx');
  assert.ok(page.includes('Receipt preview'));
  const feed = await source('app/api/social/feed/route.ts');
  assert.ok(feed.includes('Posting mode is not confirmed by this feed.'));
});

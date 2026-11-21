import assert from 'node:assert/strict';
import test from 'node:test';
import { GET } from '../app/api/nukem-list/route';

const valid = { id: 'fixture', type: 'x-handle', value: 'fixture', displayName: 'Fixture', reason: 'Fixture', evidence: '', addedAt: '2026-11-21T00:00:00Z' };

test('public list removes reporter metadata and rejects rows that cannot be rendered', async (t) => {
  const payload = { status: 'success', data: { version: 1, updatedAt: null, count: 1, entries: [{ ...valid, addedBy: 'private-reviewer' }] } };
  t.mock.method(globalThis, 'fetch', async () => Response.json(payload));
  const response = await GET();
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data.entries, [valid]);

  payload.data.entries[0].addedAt = 'invalid timestamp';
  const malformed = await GET();
  assert.equal(malformed.status, 503);
  assert.equal(malformed.headers.get('cache-control'), 'no-store');
});

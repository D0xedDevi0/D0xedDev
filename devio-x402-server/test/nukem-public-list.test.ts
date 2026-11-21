import { describe, expect, it, vi } from 'vitest';
import { getPublicList } from '../lib/nukem-store.js';

vi.mock('fs/promises', () => ({
  readFile: async () => JSON.stringify({ version: 1, updatedAt: null, entries: [
    { id: 'listed', type: 'x-handle', value: 'listed', displayName: 'Listed', reason: 'Fixture', evidence: '', addedAt: '2026-11-21T00:00:00Z', addedBy: 'private-reviewer', verified: true },
    { id: 'pending', addedBy: 'private-reviewer', verified: false },
  ] }),
  writeFile: vi.fn(),
  mkdir: vi.fn(),
}));

describe('public list projection', () => {
  it('publishes verified entries without identifying reporters', async () => {
    const result = await getPublicList();
    expect(result.count).toBe(1);
    expect(result.entries[0]).toMatchObject({ id: 'listed', displayName: 'Listed' });
    expect(result.entries[0]).not.toHaveProperty('addedBy');
  });
});

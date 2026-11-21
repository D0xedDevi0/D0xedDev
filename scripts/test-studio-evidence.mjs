import assert from 'node:assert/strict';
import test from 'node:test';
import { createReceipt, verifyReceipt } from '../app/lib/studio-evidence.ts';

const original = new File(['Base ⚡'], 'private-name.txt');
const changed = new File(['Baze ⚡'], 'other.txt');

test('the receipt contains only explicitly shared title and byte evidence', async () => {
  const receipt = await createReceipt('  Build #1  ', original);
  assert.deepEqual(Object.keys(receipt).sort(), ['bytes', 'sha256', 'title', 'type', 'version']);
  assert.equal(receipt.title, 'Build #1');
  assert.equal(receipt.bytes, original.size);
  assert.match(receipt.sha256, /^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(receipt).includes(original.name));
});

test('recipient accepts identical bytes and rejects an equal-size alteration', async () => {
  const receipt = JSON.stringify(await createReceipt('Build #1', original));
  assert.equal(await verifyReceipt(receipt, new File([original], 'renamed')), true);
  assert.equal(await verifyReceipt(receipt, changed), false);
});

test('rejects extra fields, unsupported records and oversized input', async () => {
  const receipt = await createReceipt('Build #1', original);
  for (const invalid of [{ ...receipt, mission: 'private' }, { ...receipt, version: 2 }, { ...receipt, bytes: -1 }]) {
    await assert.rejects(verifyReceipt(JSON.stringify(invalid), original));
  }
  await assert.rejects(verifyReceipt(' '.repeat(4097), original));
  await assert.rejects(createReceipt('Valid', new Blob([new Uint8Array(16 * 1024 * 1024 + 1)])));
  await assert.rejects(createReceipt(' ', original));
  await assert.rejects(createReceipt('Valid', new Blob([])));
});

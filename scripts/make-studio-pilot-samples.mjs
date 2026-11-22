// Regenerates the public Studio pilot sample files so participant C's task
// ("choose the supplied sample receipt and sample artifact") is actually
// runnable without an operator handing files over.
//
// The receipt is produced by the app's own createReceipt(), not hand-written,
// so the sample cannot drift from what the Studio UI emits.
//
// Run: node --experimental-strip-types scripts/make-studio-pilot-samples.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createReceipt } from '../app/lib/studio-evidence.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'studio-pilot');
mkdirSync(outDir, { recursive: true });

const TITLE = 'Pilot sample artifact';
const ORIGINAL = 'D0xedDev Studio pilot sample artifact.\nSafe to share. Contains nothing private.\n';

// A single changed character, byte-for-byte equal length: the verifier must
// report "no match", and the report must not be confusable with a match.
const ALTERED = ORIGINAL.replace('Safe', 'Safe'.replace('a', 'e'));

const artifactPath = join(outDir, 'sample-artifact.txt');
const alteredPath = join(outDir, 'sample-artifact-altered.txt');
const receiptPath = join(outDir, 'sample-artifact.receipt.json');

writeFileSync(artifactPath, ORIGINAL, 'utf8');
writeFileSync(alteredPath, ALTERED, 'utf8');

const receipt = await createReceipt(TITLE, new File([ORIGINAL], 'sample-artifact.txt'));
writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + '\n', 'utf8');

const bytes = Buffer.byteLength(ORIGINAL, 'utf8');
if (receipt.bytes !== bytes) throw new Error(`receipt bytes ${receipt.bytes} != ${bytes}`);
if (Buffer.byteLength(ALTERED, 'utf8') !== bytes) throw new Error('altered copy changed length');

console.log(JSON.stringify({
  artifact: 'public/studio-pilot/sample-artifact.txt',
  altered: 'public/studio-pilot/sample-artifact-altered.txt',
  receipt: 'public/studio-pilot/sample-artifact.receipt.json',
  receipt_bytes: Buffer.byteLength(JSON.stringify(receipt, null, 2) + '\n', 'utf8'),
  artifact_bytes: bytes,
  sha256: receipt.sha256,
}, null, 2));

import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
const page = readFileSync('app/devio/page.tsx', 'utf8');
assert.doesNotMatch(page, /holders\s*:\s*data\.pair\?\.fdv/, 'FDV must not be labeled as holder count');
console.log('DEVIO page does not misrepresent FDV as holders');

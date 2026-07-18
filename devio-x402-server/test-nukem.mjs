// Quick functional sanity test for the Not So Based risk engine + store.
// Writes results to a file synchronously (survives process kill / stdout buffering).
import { writeFileSync, appendFileSync } from 'fs';
import { assessEntity } from './lib/nukem-risk.js';
import { getPublicList, upsertEntry, setVerified, removeEntry } from './lib/nukem-store.js';

const OUT = '/tmp/nukem-test.log';
writeFileSync(OUT, 'START ' + new Date().toISOString() + '\n');
const log = (...a) => appendFileSync(OUT, a.join(' ') + '\n');

const run = async () => {
  log('STEP 1: getPublicList');
  const list = await getPublicList();
  log('PUBLIC LIST count = ' + list.count);
  log('mferambo verified? ' + list.entries.some(e => e.value === '@mferambo' && e.verified === true));

  log('STEP 2: assess @mferambo');
  const a1 = await assessEntity({ xHandle: '@mferambo' });
  log('SCAN @mferambo => ' + a1.verdict + ' conclusive=' + a1.conclusive + ' score=' + a1.score);

  log('STEP 3: assess random wallet');
  const a2 = await assessEntity({ walletAddress: '0x1234567890abcdef1234567890abcdef12345678' });
  log('SCAN random wallet => ' + a2.verdict + ' score=' + a2.score + ' evidence=' + JSON.stringify(a2.evidence));

  log('STEP 4: add + verify + remove wallet entry');
  await upsertEntry({ type: 'wallet', value: '0xAbC0000000000000000000000000000000000DeF', displayName: 'Test Launder', reason: 'Test', addedBy: 'admin' });
  const list2 = await getPublicList();
  log('After add (unverified) public count = ' + list2.count);
  const id = 'wallet:0xabc0000000000000000000000000000000def';
  await setVerified(id, true);
  const list3 = await getPublicList();
  log('After verify public count = ' + list3.count);
  await removeEntry(id);
  const list4 = await getPublicList();
  log('After remove public count = ' + list4.count);

  log('ALL CHECKS DONE');
  process.exit(0);
};
run().catch((e) => { log('TEST ERROR ' + (e && e.stack || e)); process.exit(1); });

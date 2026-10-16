import test from 'node:test';
import assert from 'node:assert/strict';
import { trustedSourceUrl } from '../src/sources.js';
test('untrusted metadata URLs cannot access localhost, cloud metadata or arbitrary hosts',()=>{
 for(const url of ['http://localhost/a','https://169.254.169.254/','https://127.0.0.1/','https://[::1]/','https://helixa.xyz.evil.test/','https://user:pass@helixa.xyz/','http://helixa.xyz/'])assert.throws(()=>trustedSourceUrl(url));
});
test('canonical public codex sources remain fetchable',()=>{
 for(const url of ['https://arweave.net/id/1.json','https://gist.githubusercontent.com/u/a/raw/codex.json','https://helixa.xyz/multipass/data/looper-activated-roster.json'])assert.equal(trustedSourceUrl(url),url);
});

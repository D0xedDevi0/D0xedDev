import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
const text = readFileSync('public/llms.txt','utf8');
const publicSection = text.split('## Public API')[1].split('## Premium API')[0];
const premiumSection = text.split('## Premium API')[1].split('## Learn')[0];
for (const path of ['/api/hub-data','/api/agents/analytics','/api/tasks','/api/collaborations']) {
  assert(!publicSection.includes(`d0xeddev.com${path})`), `${path} is currently 402, not a no-payment API`);
  assert(premiumSection.includes(`d0xeddev.com${path})`), `${path} should be identified as x402`);
}
for (const path of ['/api/staking/stats','/api/governance/stats','/api/sponsorships','/api/eth-skills']) {
  assert(!publicSection.includes(`d0xeddev.com${path})`), `${path} is unavailable and should not be advertised as a healthy public API`);
}
assert(!text.includes('(same runtime as'), 'separate origins must not be described as the same runtime');
assert(!text.includes('Public docs and JSON endpoints carry no payment wall'), 'generic free-endpoint assertion is inaccurate');
const catalog = readFileSync('app/.well-known/ai-catalog.json/route.ts','utf8');
assert(!catalog.includes('staking and governance stats'), 'unavailable services should not be promised in catalog');
assert(!catalog.includes('Public read endpoints need no key and no payment'), 'some read routes are x402 gated');
assert(catalog.includes('https://www.d0xeddev.com/api/hub-data'), 'premium example must be a verified challenged endpoint');
assert(catalog.includes('https://www.d0xeddev.com/api/mesh'), 'mesh JSON entry must use the JSON endpoint');
const agent = readFileSync('app/.well-known/agent.json/route.ts','utf8');
assert(!agent.includes('paymentAddress:'), 'do not advertise stale hardcoded payment address');
assert(!/network:\s*["']base["']/.test(agent), 'payment network must come from the challenge');
assert.match(text, /Scam score.*POST/, 'scam-score method must be explicit');
console.log('machine discovery availability assertions passed');

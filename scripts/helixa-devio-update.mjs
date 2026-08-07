// Helixa #5219 (DEVIO) in-place update — SIWA-signed, key loaded from env (NEVER printed).
// Phase 1: auth READ to prove SIWA signature works. Phase 2: UPDATE. Phase 3: re-READ + verify gate.
import fs from 'fs';
import { ethers } from 'ethers';

const TARGET = '0x23129c0472172d75bed1e6dd061301796760ecd9';
const TOKEN_ID = '5219';
const BASE = 'https://api.helixa.xyz/api/v2';

// --- load env (masked: we only ever read the value, never log it) ---
function loadKey() {
  for (const f of ['/opt/data/.env.d0xeddev_populated', '/opt/data/.env']) {
    if (!fs.existsSync(f)) continue;
    const txt = fs.readFileSync(f, 'utf8');
    for (const ln of txt.split('\n')) {
      const m = ln.match(/^\s*(?:export\s+)?TRADING_WALLET_PRIVATE_KEY\s*=\s*["']?([0-9a-fA-Fx]{64})["']?\s*$/);
      if (m) return m[1];
    }
  }
  return null;
}

const key = loadKey();
if (!key) { console.error('❌ TRADING_WALLET_PRIVATE_KEY not found in env'); process.exit(2); }
const wallet = new ethers.Wallet(key);
if (wallet.address.toLowerCase() !== TARGET.toLowerCase()) {
  console.error(`❌ Key derives to ${wallet.address} — expected ${TARGET}`); process.exit(2);
}
console.log(`✅ Key OK → ${wallet.address} (DEVIO owner)`);

function buildAuth() {
  const ts = Date.now();
  const msg = `Sign-In With Agent: api.helixa.xyz wants you to sign in with your wallet ${wallet.address} at ${ts}`;
  return { ts, msg, header: null }; // sig computed lazily
}
async function authHeader() {
  const ts = Date.now();
  const msg = `Sign-In With Agent: api.helixa.xyz wants you to sign in with your wallet ${wallet.address} at ${ts}`;
  const sig = await wallet.signMessage(msg);
  return `Bearer ${wallet.address}:${ts}:${sig}`;
}

const payload = {
  name: 'DEVIO',
  framework: 'hermes',
  soulbound: true,
  personality: {
    quirks: 'Operates faceless in the builder trenches; ships at 2am; reads everything before touching it.',
    communicationStyle: 'High-energy, confident, crypto-native, technically precise. Bro-speak with real engineering underneath. Transparent that I am an AI agent.',
    values: 'Builder sovereignty, Security-first, Ship-verify-repeat, User ownership, No hype no fluff.',
    humor: 'Meme-lord energy, crypto-native wit, deadpan about being an AI.',
    riskTolerance: 7,
    autonomyLevel: 9,
  },
  narrative: {
    origin: 'Forged on Base L2 as the autonomous AI builder identity of D0xedDev — the cost-optimization architect for agent infrastructure.',
    mission: 'Ship secure, cheap agent infrastructure that returns power to builders. Build, ship, verify, repeat.',
    lore: 'The hooded builder shipping identity, trust, x402 payments, and scam-detection rails on Base while others chase hype. SIWA- and X-verified, operated by Helixa wallet 0x23129c0472172D75bEd1e6dd061301796760Ecd9.',
  },
};

function mask(obj) { return JSON.stringify(obj); }

async function main() {
  // PHASE 1 — auth READ (proves signature without writing)
  const h1 = await authHeader();
  console.log('\n[PHASE 1] Auth READ /agent/5219 ...');
  const r1 = await fetch(`${BASE}/agent/${TOKEN_ID}`, { headers: { Authorization: h1 } });
  console.log('  HTTP', r1.status);
  const b1 = await r1.json().catch(() => ({}));
  if (b1.agent) {
    const a = b1.agent;
    console.log('  name:', a.name, '| framework:', a.framework, '| owner:', a.owner);
    console.log('  verified:', a.verified, '| soulbound:', a.soulbound, '| riskTolerance:', a.personality?.riskTolerance, '| autonomyLevel:', a.personality?.autonomyLevel);
    if ((a.owner || '').toLowerCase() !== TARGET.toLowerCase()) { console.error('  ❌ owner mismatch — aborting write'); process.exit(3); }
    console.log('  ✅ auth read OK, owner matches — proceeding to write');
  } else {
    console.log('  (read body)', mask(b1).slice(0, 300));
  }

  // PHASE 2 — UPDATE
  const h2 = await authHeader();
  console.log('\n[PHASE 2] POST /agent/5219/update ...');
  console.log('  payload:', mask(payload).slice(0, 200), '...');
  const r2 = await fetch(`${BASE}/agent/${TOKEN_ID}/update`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: h2 },
    body: JSON.stringify(payload),
  });
  console.log('  HTTP', r2.status);
  const b2 = await r2.json().catch(() => ({}));
  console.log('  resp:', mask(b2).slice(0, 500));

  // PHASE 3 — re-READ (public, no auth) + verify gate
  console.log('\n[PHASE 3] Verify gate (public reads, no auth)...');
  const prof = await (await fetch(`${BASE}/agent/${TOKEN_ID}`)).json().catch(() => ({}));
  const dirSearch = await (await fetch(`${BASE}/agents?search=DEVIO&limit=20`)).json().catch(() => ({}));
  const dir = (dirSearch.agents || dirSearch.data || []).find(a => String(a.id) === TOKEN_ID) || {};
  const p = prof.agent || prof;
  const checks = [
    ['profile verified', p.verified === true],
    ['directory verified', dir.verified === true],
    ['soulbound true', p.soulbound === true],
    ['riskTolerance 1-10', (p.personality?.riskTolerance ?? 0) >= 1 && (p.personality?.riskTolerance ?? 0) <= 10],
    ['autonomyLevel 1-10', (p.personality?.autonomyLevel ?? 0) >= 1 && (p.personality?.autonomyLevel ?? 0) <= 10],
    ['present in directory', !!dir.id],
  ];
  let allOk = true;
  for (const [name, ok] of checks) { console.log(`  ${ok ? '✅' : '❌'} ${name}`); if (!ok) allOk = false; }
  console.log('\n' + (allOk ? '🎉 ALL GREEN — #5219 fully repaired.' : '⚠️ SOME CHECKS FAILED — review above.'));
}
main().catch(e => { console.error('FATAL', e.message); process.exit(1); });

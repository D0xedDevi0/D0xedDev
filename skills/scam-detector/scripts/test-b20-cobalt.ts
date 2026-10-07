/**
 * Scam Detector — B20 / Cobalt test suite
 *
 * Two tiers:
 *   1. Offline assertions on the pure decoders + risk-flag mapping (always runs).
 *   2. Live Base-mainnet checks against a real B20 precompile token (runs with `--live`).
 *
 * Usage:
 *   npx tsx skills/scam-detector/scripts/test-b20-cobalt.ts            # offline only
 *   npx tsx skills/scam-detector/scripts/test-b20-cobalt.ts --live     # + mainnet reads
 */

import {
  B20_ALWAYS_BLOCK,
  B20_NO_SUPPLY_CAP,
  B20_WAD_PRECISION,
  b20RiskFlags,
  decodePausedFeatures,
  decodePolicyId,
  inspectB20Token,
  parseB20Address,
  type B20Inspection,
  type B20PolicyBinding,
} from './b20-cobalt.js';
import { createBaseProvider } from './onchain-analyzer.js';
import { calculateSafetyScore, getRecommendation } from './risk-flags.js';

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function binding(partial: Partial<B20PolicyBinding> & { scope: B20PolicyBinding['scope'] }): B20PolicyBinding {
  return {
    policyId: '2',
    policyType: 'BLOCKLIST',
    configured: true,
    defaultAllow: true,
    inverted: false,
    ...partial,
  };
}

function inspection(partial: Partial<B20Inspection>): B20Inspection {
  return {
    available: true,
    isB20: true,
    variant: 'ASSET',
    initialized: true,
    decimals: 18,
    totalSupply: '1000000000000000000000000000',
    supplyCap: B20_NO_SUPPLY_CAP.toString(),
    uncapped: true,
    pausedFeatures: [],
    pausedNames: [],
    multiplier: B20_WAD_PRECISION.toString(),
    rebaseActive: false,
    policies: [],
    seizePossible: false,
    transferGated: false,
    ...partial,
  };
}

const flag = (insp: B20Inspection, id: string) => b20RiskFlags(insp).find((f) => f.id === id);

async function offline() {
  console.log('\n── 1. Address layout ────────────────────────────────────────');
  const asset = parseB20Address('0xb20000000000000000000001c56680f11d76b4cb');
  check('real B20 token address parses as B20 + ASSET', asset.isB20Prefix && asset.variant === 'ASSET');
  const stable = parseB20Address('0xb200000000000000000001000000000000000001');
  check('variant byte 0x01 parses as STABLECOIN', stable.variant === 'STABLECOIN');
  const factory = parseB20Address('0xB20f000000000000000000000000000000000000');
  check('factory 0xB20f… is not a B20 token address', !factory.isB20Prefix);
  check('ordinary ERC-20 address is not B20', !parseB20Address('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913').isB20Prefix);

  console.log('\n── 2. Policy id decoding ───────────────────────────────────');
  const zero = decodePolicyId(0n);
  check('id 0 == ALWAYS_ALLOW (nobody denied)', zero.isAlwaysAllow && zero.defaultAllow);
  const blocked = decodePolicyId(B20_ALWAYS_BLOCK);
  check('ALWAYS_BLOCK decodes as ALLOWLIST + deny-by-default', blocked.isAlwaysBlock && blocked.policyType === 'ALLOWLIST' && !blocked.defaultAllow);
  check('BLOCKLIST authorizes by default', decodePolicyId(2n).defaultAllow && decodePolicyId(2n).policyType === 'BLOCKLIST');
  check('UNION denies by default', !decodePolicyId((2n << 56n) | 5n).defaultAllow);
  check('INTERSECT authorizes by default', decodePolicyId((3n << 56n) | 7n).defaultAllow);
  const inverted = decodePolicyId((1n << 63n) | (1n << 56n) | 9n);
  check('bit 63 inverts an ALLOWLIST to allow-by-default', inverted.inverted && inverted.defaultAllow);
  check('counter is the low 56 bits', decodePolicyId((1n << 56n) | 123n).counter === 123n);

  console.log('\n── 3. Pause decoding ───────────────────────────────────────');
  const paused = decodePausedFeatures([0n, 3n]);
  check('pausedFeatures [0,3] maps to TRANSFER + SEIZE', paused.names.join(',') === 'TRANSFER,SEIZE');

  console.log('\n── 4. Risk flags ───────────────────────────────────────────');
  const clean = inspection({});
  check('default B20: only uncapped-supply fires', b20RiskFlags(clean).filter((f) => f.detected).length === 1);
  check('default B20: uncapped supply is HIGH', flag(clean, 'b20_uncapped_supply')?.level === 'HIGH');
  check('default B20: no seizure flag (ALWAYS_ALLOW denies nobody)', flag(clean, 'b20_issuer_seize')?.detected === false);

  const seizable = inspection({
    seizePossible: true,
    policies: [binding({ scope: 'SEIZE_EXEMPT_POLICY', policyId: '288230376151711745', policyType: 'ALLOWLIST', defaultAllow: false })],
  });
  check('seize configured ⇒ CRITICAL issuer-seize flag', flag(seizable, 'b20_issuer_seize')?.level === 'CRITICAL' && flag(seizable, 'b20_issuer_seize')?.detected === true);

  const gated = inspection({
    transferGated: true,
    policies: [binding({ scope: 'TRANSFER_SENDER_POLICY', policyType: 'ALLOWLIST', defaultAllow: false })],
  });
  check('allowlisted transfers ⇒ HIGH transfer-gated flag', flag(gated, 'b20_transfer_gated')?.level === 'HIGH' && flag(gated, 'b20_transfer_gated')?.detected === true);
  check('a plain BLOCKLIST scope is not reported as gated', flag(inspection({ policies: [binding({ scope: 'TRANSFER_SENDER_POLICY' })] }), 'b20_transfer_gated')?.detected === false);

  const frozen = inspection({ pausedFeatures: [0], pausedNames: ['TRANSFER'] });
  check('TRANSFER paused ⇒ CRITICAL exit-block flag', flag(frozen, 'b20_transfer_paused')?.level === 'CRITICAL' && flag(frozen, 'b20_transfer_paused')?.detected === true);
  const otherPause = inspection({ pausedFeatures: [2], pausedNames: ['BURN'] });
  check('BURN paused ⇒ MEDIUM, not the CRITICAL transfer flag', flag(otherPause, 'b20_feature_paused')?.level === 'MEDIUM' && flag(otherPause, 'b20_transfer_paused')?.detected === false);

  const rebased = inspection({ multiplier: '1500000000000000000', rebaseActive: true });
  check('multiplier != 1e18 ⇒ MEDIUM rebase flag', flag(rebased, 'b20_rebase_multiplier')?.level === 'MEDIUM' && flag(rebased, 'b20_rebase_multiplier')?.detected === true);

  const capped = inspection({ supplyCap: '1000000000000000000000000', uncapped: false });
  check('supply cap set ⇒ uncapped flag clears', flag(capped, 'b20_uncapped_supply')?.detected === false);

  check('non-B20 tokens produce zero flags', b20RiskFlags(inspection({ isB20: false })).length === 0);
  check('unavailable RPC produces zero flags (never a false accusation)', b20RiskFlags(inspection({ available: false, error: 'rpc down' })).length === 0);

  console.log('\n── 5. Scoring integration ──────────────────────────────────');
  const worst = inspection({
    seizePossible: true,
    transferGated: true,
    pausedFeatures: [0],
    pausedNames: ['TRANSFER'],
    rebaseActive: true,
    multiplier: '2000000000000000000',
    policies: [
      binding({ scope: 'SEIZE_EXEMPT_POLICY', policyType: 'ALLOWLIST', defaultAllow: false }),
      binding({ scope: 'TRANSFER_SENDER_POLICY', policyType: 'ALLOWLIST', defaultAllow: false }),
    ],
  });
  const worstScore = calculateSafetyScore(b20RiskFlags(worst));
  check(`hostile B20 (seize + gated + frozen transfers + rebase) scores CRITICAL ≤20 (got ${worstScore})`, worstScore <= 20);
  check('hostile B20 recommendation is BLOCK/AVOID', ['BLOCK', 'AVOID'].includes(getRecommendation(worstScore)));

  console.log('\n── 6. Trading-engine hard veto ─────────────────────────────');
  const { validateTradeRisk } = await import('../../trading-engine/scripts/risk-guard.js');
  const stubProvider = { getBalance: async () => 10n ** 18n } as unknown as Parameters<typeof validateTradeRisk>[2];
  const stubWallet = { address: '0x000000000000000000000000000000000000dEaD' } as unknown as Parameters<typeof validateTradeRisk>[1];

  const signal = (flags: ReturnType<typeof b20RiskFlags>, score: number) => ({
    tokenAddress: '0xb20000000000000000000001c56680f11d76b4cb',
    poolAddress: '0x0000000000000000000000000000000000000001',
    initialLiquidityEth: 5,
    safetyScore: score,
    riskProfile: { tokenAddress: '0xb20000000000000000000001c56680f11d76b4cb', safetyScore: score, riskLevel: 'LOW' as const, flags, warnings: [], recommendation: 'CAUTION' as const, analyzedAt: new Date().toISOString() },
    detectedAt: new Date().toISOString(),
  });

  const seizeSignal = signal(b20RiskFlags(seizable), 90);
  const vetoed = await validateTradeRisk(seizeSignal, stubWallet, stubProvider);
  check('seizure-enabled B20 is vetoed even at a 90/100 score', !vetoed.approved && /Hard veto/.test(vetoed.reason ?? ''), vetoed.reason);

  const plainSignal = signal(b20RiskFlags(inspection({} as Partial<B20Inspection>)), 90);
  const allowed = await validateTradeRisk(plainSignal, stubWallet, stubProvider);
  check('default B20 (no issuer powers) still passes the guard', allowed.approved, allowed.reason);

  process.env.ALLOW_ISSUER_CONTROLLED_TOKENS = 'true';
  const overridden = await validateTradeRisk(signal(b20RiskFlags(seizable), 90), stubWallet, stubProvider);
  delete process.env.ALLOW_ISSUER_CONTROLLED_TOKENS;
  check('ALLOW_ISSUER_CONTROLLED_TOKENS=true is an explicit opt-out', overridden.approved, overridden.reason);
}

async function live() {
  console.log('\n── 6. Live Base mainnet (real B20 precompile) ──────────────');
  const provider = createBaseProvider();
  // Deployed by the B20Factory in the ~28h window before this suite was written.
  const token = process.env.B20_TEST_TOKEN || '0xb20000000000000000000001c56680f11d76b4cb';

  const insp = await inspectB20Token(token, provider);
  check(`B20Factory.isB20(${token}) === true`, insp.available && insp.isB20);
  check('variant decoded from address byte', insp.variant === 'ASSET');
  check('default scope ALWAYS_ALLOW (policyId 0 = seizure unreachable)', insp.policies.every((p) => p.policyId === '0') && !insp.seizePossible);
  check('multiplier readable and 1e18 (no rebase)', insp.multiplier === B20_WAD_PRECISION.toString());
  check('supplyCap readable (uncapped sentinel)', insp.supplyCap !== null);
  check('pausedFeatures readable', Array.isArray(insp.pausedFeatures));
  console.log(`     → variant=${insp.variant} decimals=${insp.decimals} supplyCap=${insp.supplyCap} paused=[${insp.pausedNames}] multiplier=${insp.multiplier}`);

  const notB20 = await inspectB20Token('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', provider);
  check('USDC (ERC-20) is correctly NOT reported as B20', notB20.available && !notB20.isB20 && b20RiskFlags(notB20).length === 0);
}

async function main() {
  console.log('🟦 Scam Detector — B20 / Cobalt suite');
  await offline();
  if (process.argv.includes('--live')) {
    await live();
  } else {
    console.log('\n(offline only — pass --live for Base mainnet reads)');
  }
  console.log(`\n${failed === 0 ? '✅' : '❌'} ${passed} passed, ${failed} failed\n`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('❌ Suite crashed:', err);
  process.exit(1);
});

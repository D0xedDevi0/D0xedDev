/**
 * scripts/validate-env.ts
 *
 * D0xedDev Startup Env Validator — check your setup before launch, fam 🟦
 *
 * Validates ALL required environment variables across every service in the
 * D0xedDev Agent Hub. Loads from the project-root .env file automatically.
 *
 * Usage:
 *   npx tsx scripts/validate-env.ts           # Standard check
 *   npx tsx scripts/validate-env.ts --verbose  # Show all optional warnings
 *   npx tsx scripts/validate-env.ts --strict   # Treat optional vars as required
 *
 * Exit codes:
 *   0 — All required vars are set
 *   1 — One or more required vars are missing or invalid
 */

import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// ─── Load .env ────────────────────────────────────────────────────────────────

function loadDotEnv(): void {
  const envPath = resolve(ROOT, '.env');
  if (!existsSync(envPath)) return;

  const lines = readFileSync(envPath, 'utf-8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key   = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim();
    if (key && !(key in process.env)) {
      process.env[key] = value;
    }
  }
}

// ─── Validation helpers ───────────────────────────────────────────────────────

const ETH_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const PLACEHOLDER_VALUES = [
  'your_private_key_here',
  'your-private-key-here',
  'your_key_here',
  'placeholder',
  'changeme',
  'CHANGEME',
];

function isPlaceholder(value: string): boolean {
  return PLACEHOLDER_VALUES.some((p) => value.toLowerCase().includes(p.toLowerCase()));
}

// ─── ENV Groups ───────────────────────────────────────────────────────────────

interface EnvGroup {
  required: string[];
  optional: string[];
  condition?: () => boolean;
}

const ENV_GROUPS: Record<string, EnvGroup> = {
  core: {
    required: ['X402_NETWORK', 'X402_SERVER_PORT', 'X402_PAYMENT_ADDRESS'],
    optional: ['NODE_ENV'],
  },
  cdp: {
    required: ['CDP_JWT_API_KEY_NAME', 'CDP_JWT_API_KEY_SECRET'],
    optional: [],
    condition: () => process.env.X402_NETWORK === 'mainnet',
  },
  database: {
    required: ['DATABASE_URL'],
    optional: [],
  },
  trading: {
    required: ['ALCHEMY_API_KEY'],
    optional: [
      'TRADING_WALLET_PRIVATE_KEY',
      'TRADING_WALLET_ADDRESS',
      'TRADING_DRY_RUN',
      'TRADING_KILL_SWITCH',
      'TRADING_LIVE_APPROVAL',
      'TRADING_READINESS_REQUIRED',
      'ADMIN_WALLET',
      'ETH_PER_TRADE',
      'MAX_SLIPPAGE_BPS',
      'MIN_TRADE_SAFETY_SCORE',
      'TAKE_PROFIT_PERCENT',
      'STOP_LOSS_PERCENT',
      'MAX_HOLD_MINUTES',
      'MAX_OPEN_POSITIONS',
      'DAILY_LOSS_LIMIT_ETH',
      'MAX_DRAWDOWN_ETH',
      'MAX_FAILED_TRADES',
    ],
  },
  social: {
    required: [],
    optional: [
      'TWITTER_API_KEY',
      'TWITTER_API_SECRET',
      'TWITTER_ACCESS_TOKEN',
      'TWITTER_ACCESS_SECRET',
      'TWITTER_BEARER_TOKEN',
      'SOCIAL_DRY_RUN',
      'SOCIAL_POST_INTERVAL_MINUTES',
      'SOCIAL_PLATFORMS_ENABLED',
      'FARCASTER_API_KEY',
      'FARCASTER_SIGNER_UUID',
      'MOLTBOOK_API_KEY',
    ],
  },
  ml: {
    required: [],
    optional: ['ML_MODEL_SERVER_URL', 'ML_INFERENCE_PORT', 'BASESCAN_API_KEY'],
  },
  monitoring: {
    required: [],
    optional: ['SENTRY_DSN_BACKEND'],
  },
};

// ─── Special validators ───────────────────────────────────────────────────────

interface SpecialCheck {
  key: string;
  validate: (value: string) => boolean;
  hint: string;
}

const SPECIAL_VALIDATORS: SpecialCheck[] = [
  {
    key: 'DATABASE_URL',
    validate: (v) => {
      if (!v.startsWith('postgresql://') && !v.startsWith('postgres://')) return false;
      // Basic structure check: must have host and database components
      try { return new URL(v).hostname.length > 0; } catch { return false; }
    },
    hint: 'Must be a valid postgresql://user:pass@host:port/dbname connection string',
  },
  {
    key: 'X402_PAYMENT_ADDRESS',
    validate: (v) => ETH_ADDRESS_RE.test(v),
    hint: 'Must be a valid Ethereum address (0x + 40 hex chars)',
  },
  {
    key: 'TRUSTED_ADMIN_WALLET',
    validate: (v) => ETH_ADDRESS_RE.test(v),
    hint: 'Must be a valid Ethereum address (0x + 40 hex chars)',
  },
  {
    key: 'TRADING_WALLET_PRIVATE_KEY',
    validate: (v) => !isPlaceholder(v),
    hint: 'Must not be a placeholder value',
  },
  {
    key: 'WALLET_PRIVATE_KEY',
    validate: (v) => !isPlaceholder(v),
    hint: 'Must not be a placeholder value',
  },
  {
    key: 'FLYWHEEL_WALLET_PRIVATE_KEY',
    validate: (v) => !isPlaceholder(v),
    hint: 'Must not be a placeholder value',
  },
];

// ─── Main validation logic ─────────────────────────────────────────────────────

interface ValidationSummary {
  errors: string[];
  optionalWarnings: string[];
}

function validateGroup(
  name: string,
  group: EnvGroup,
  strict: boolean,
  verbose: boolean,
  summary: ValidationSummary,
): string {
  // Check condition — skip group if condition returns false
  if (group.condition && !group.condition()) {
    return `⚠️  ${name}: Skipped (condition not met — not required in this mode)`;
  }

  const requiredList = strict
    ? [...group.required, ...group.optional]
    : group.required;

  const missingRequired: string[] = [];
  const missingOptional: string[] = [];
  const invalidVars: string[] = [];

  for (const key of requiredList) {
    const value = process.env[key];
    if (!value || value.trim() === '') {
      missingRequired.push(key);
    } else {
      // Run special validators for vars that have one
      const special = SPECIAL_VALIDATORS.find((s) => s.key === key);
      if (special && !special.validate(value.trim())) {
        invalidVars.push(`${key} (${special.hint})`);
      }
    }
  }

  for (const key of group.optional) {
    if (strict) continue; // already checked in requiredList above
    const value = process.env[key];
    if (!value || value.trim() === '') {
      missingOptional.push(key);
    }
  }

  // Push errors
  for (const key of missingRequired) {
    summary.errors.push(`${name}.${key} is missing`);
  }
  for (const info of invalidVars) {
    summary.errors.push(`${name}.${info}`);
  }
  for (const key of missingOptional) {
    summary.optionalWarnings.push(`${name}: ${key} not set`);
  }

  // Build status line
  const allRequiredSet = missingRequired.length === 0 && invalidVars.length === 0;
  const optCount = group.optional.length;

  if (!allRequiredSet) {
    const issues = [...missingRequired.map((k) => `${k} missing`), ...invalidVars].join(', ');
    return `❌ ${name}: ${issues}`;
  }

  if (group.required.length === 0 && optCount > 0) {
    const notSetCount = missingOptional.length;
    const label = notSetCount > 0
      ? `⚠️  ${name}: 0 required, ${optCount} optional checked (${notSetCount} not set)`
      : `✅ ${name}: 0 required, ${optCount} optional checked`;
    if (verbose && notSetCount > 0) {
      for (const key of missingOptional) {
        console.log(`       ↳ ${key} not set`);
      }
    }
    return label;
  }

  const optSuffix = optCount > 0 ? ` (${optCount} optional vars checked)` : '';
  const warnSuffix = missingOptional.length > 0 && !verbose
    ? ` — ⚠️ ${missingOptional.length} optional not set`
    : '';
  return `✅ ${name}: All ${group.required.length} required vars set${optSuffix}${warnSuffix}`;
}

// ─── Entry point ──────────────────────────────────────────────────────────────

function main(): void {
  loadDotEnv();

  const args = process.argv.slice(2);
  const verbose = args.includes('--verbose');
  const strict  = args.includes('--strict');

  console.log('\n🟦 D0xedDev Env Validator — Checking your setup fam...\n');

  const summary: ValidationSummary = { errors: [], optionalWarnings: [] };
  const lines: string[] = [];

  for (const [name, group] of Object.entries(ENV_GROUPS)) {
    const line = validateGroup(name, group, strict, verbose, summary);
    lines.push(line);
    console.log(` ${line}`);
  }

  console.log('');

  if (summary.errors.length === 0) {
    console.log('Result: ✅ All required environment variables are configured!');
    if (summary.optionalWarnings.length > 0) {
      console.log(`Optional warnings: ${summary.optionalWarnings.length} (run with --verbose for details)`);
      if (verbose) {
        for (const w of summary.optionalWarnings) {
          console.log(`  ↳ ⚠️  ${w}`);
        }
      }
    }
    console.log('\nLFG 🚀\n');
    process.exit(0);
  } else {
    console.log(`Result: ❌ ${summary.errors.length} required variable(s) missing or invalid:\n`);
    for (const err of summary.errors) {
      console.log(`  ❌ ${err}`);
    }
    console.log('\n  Set these in your .env file before launching. See .env.example for reference.\n');
    process.exit(1);
  }
}

main();

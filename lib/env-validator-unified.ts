/**
 * 🛡️ Unified Environment Variable Validator — D0xedDev Agent Hub
 *
 * Validates required environment variables for ALL services in a single place.
 * Use this from deploy scripts or startup to catch misconfigs before they bite you fr fr 🦞
 *
 * Services covered:
 *   - x402-server     — Express payment server
 *   - trading-engine  — Autonomous trading engine
 *   - social-engine   — Twitter/Farcaster social posting
 *   - ml-pipeline     — Python ML scam detector
 *   - frontend        — Next.js app (NEXT_PUBLIC_* vars)
 *
 * Also validates:
 *   - ETH address format (0x + 40 hex chars)
 *   - URL format (http/https)
 *   - Numeric values
 *   - Wallet isolation (payment ≠ admin ≠ trading wallets)
 */

/** Regex for a valid Ethereum address (0x + 40 hex chars). */
const ETH_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;

/** Regex for a valid http/https URL. */
const URL_RE = /^https?:\/\/.+/;

/** Regex for a hex-encoded private key (with or without 0x prefix). */
const PRIVATE_KEY_RE = /^(0x)?[a-fA-F0-9]{64}$/;

// ─── Validation helpers ────────────────────────────────────────────────────────

function isEthAddress(v: string): boolean {
  return ETH_ADDRESS_RE.test(v);
}

function isUrl(v: string): boolean {
  try {
    new URL(v);
    return URL_RE.test(v);
  } catch {
    return false;
  }
}

function isNumeric(v: string): boolean {
  return !isNaN(Number(v)) && v.trim() !== '';
}

function isPrivateKey(v: string): boolean {
  return PRIVATE_KEY_RE.test(v);
}

// ─── Env rule type ─────────────────────────────────────────────────────────────

interface EnvRule {
  key: string;
  description: string;
  validate?: (v: string) => boolean;
  hint?: string;
  optional?: boolean;
}

// ─── Per-service var definitions ───────────────────────────────────────────────

/** Required vars for the x402 Express payment server. */
const X402_SERVER_VARS: EnvRule[] = [
  {
    key: 'X402_PAYMENT_ADDRESS',
    description: 'Payment recipient wallet address',
    validate: isEthAddress,
    hint: 'Must be a valid Ethereum address (0x + 40 hex chars)',
  },
  {
    key: 'ADMIN_WALLET',
    description: 'Admin wallet address for privileged operations',
    validate: isEthAddress,
    hint: 'Must be a valid Ethereum address (0x + 40 hex chars)',
  },
  {
    key: 'DATABASE_URL',
    description: 'PostgreSQL connection string for Prisma',
    validate: (v) => v.length > 0,
    hint: 'Must be a non-empty connection string',
  },
  {
    key: 'BASE_RPC_URL',
    description: 'Base L2 RPC endpoint',
    validate: isUrl,
    hint: 'Must be a valid http/https URL',
  },
  {
    key: 'OPENAI_API_KEY',
    description: 'OpenAI API key for LLM features',
    validate: (v) => v.startsWith('sk-'),
    hint: 'Must start with sk-',
  },
];

/** Required vars for the trading engine. */
const TRADING_ENGINE_VARS: EnvRule[] = [
  {
    key: 'ALCHEMY_API_KEY',
    description: 'Alchemy API key for Base Mainnet RPC',
    validate: (v) => v.length > 0,
    hint: 'Must be a non-empty Alchemy API key',
  },
  {
    key: 'TRADING_WALLET_PRIVATE_KEY',
    description: 'Dedicated hot wallet private key for trade execution',
    validate: isPrivateKey,
    hint: 'Must be a 32-byte hex string (64 chars, with or without 0x prefix)',
  },
  {
    key: 'TRADING_WALLET_ADDRESS',
    description: 'Derived address of the trading wallet (optional — used for static isolation checks)',
    validate: isEthAddress,
    hint: 'Must be a valid Ethereum address (0x + 40 hex chars); derived from TRADING_WALLET_PRIVATE_KEY',
    optional: true,
  },
];

/** Required vars for the social engine. */
const SOCIAL_ENGINE_VARS: EnvRule[] = [
  {
    key: 'TWITTER_API_KEY',
    description: 'Twitter/X API key for social posting',
    validate: (v) => v.length > 0,
    hint: 'Must be a non-empty Twitter API key',
  },
  {
    key: 'TWITTER_API_SECRET',
    description: 'Twitter/X API secret',
    validate: (v) => v.length > 0,
    hint: 'Must be a non-empty Twitter API secret',
  },
  {
    key: 'TWITTER_ACCESS_TOKEN',
    description: 'Twitter/X OAuth access token',
    validate: (v) => v.length > 0,
    hint: 'Must be a non-empty Twitter access token',
  },
  {
    key: 'TWITTER_ACCESS_SECRET',
    description: 'Twitter/X OAuth access secret',
    validate: (v) => v.length > 0,
    hint: 'Must be a non-empty Twitter access secret',
  },
];

/** Required vars for the ML pipeline (used by Python server + TS scripts). */
const ML_PIPELINE_VARS: EnvRule[] = [
  {
    key: 'ML_SERVER_URL',
    description: 'ML inference server URL',
    validate: isUrl,
    hint: 'Must be a valid http/https URL (e.g. http://localhost:5050)',
    optional: true,
  },
];

/** Required vars for the Next.js frontend. */
const FRONTEND_VARS: EnvRule[] = [
  {
    key: 'NEXT_PUBLIC_API_URL',
    description: 'x402 server base URL (used by frontend API proxy)',
    validate: isUrl,
    hint: 'Must be a valid http/https URL (e.g. https://api.d0xeddev.com)',
    optional: true,
  },
  {
    key: 'NEXT_PUBLIC_CHAIN_ID',
    description: 'Base chain ID (8453 = mainnet, 84532 = testnet)',
    validate: isNumeric,
    hint: 'Must be a numeric chain ID',
    optional: true,
  },
];

// ─── Wallet isolation check ────────────────────────────────────────────────────

/**
 * Validate that the trading wallet, payment wallet, and admin wallet are all
 * DIFFERENT addresses. Using the same wallet for multiple roles is a critical
 * safety hazard — trading losses could drain your payment or admin wallet 😬
 */
function validateWalletIsolation(errors: string[]): void {
  // Derive addresses from private keys where possible
  const tradingKey = process.env.TRADING_WALLET_PRIVATE_KEY;
  const paymentAddr = process.env.X402_PAYMENT_ADDRESS?.toLowerCase();
  const adminAddr = process.env.ADMIN_WALLET?.toLowerCase();

  if (!tradingKey || !isPrivateKey(tradingKey)) return; // Already caught by TRADING_ENGINE_VARS check

  // We can't import ethers here without introducing a runtime dependency,
  // so we compare X402_PAYMENT_ADDRESS and ADMIN_WALLET to TRADING_WALLET_ADDRESS if set.
  // TRADING_WALLET_ADDRESS is an optional env var containing the derived address
  // from TRADING_WALLET_PRIVATE_KEY — set it to enable isolation checks here.
  // The trading engine itself always derives and checks the address at runtime.
  const tradingAddr = process.env.TRADING_WALLET_ADDRESS?.toLowerCase();

  if (tradingAddr) {
    if (paymentAddr && tradingAddr === paymentAddr) {
      errors.push(
        '  ❌ WALLET ISOLATION: TRADING_WALLET_ADDRESS matches X402_PAYMENT_ADDRESS! ' +
        'Trading and payment wallets MUST be different addresses. This is a critical safety requirement.'
      );
    }
    if (adminAddr && tradingAddr === adminAddr) {
      errors.push(
        '  ❌ WALLET ISOLATION: TRADING_WALLET_ADDRESS matches ADMIN_WALLET! ' +
        'Trading and admin wallets MUST be different addresses. This is a critical safety requirement.'
      );
    }
  }

  if (paymentAddr && adminAddr && paymentAddr === adminAddr) {
    errors.push(
      '  ❌ WALLET ISOLATION: X402_PAYMENT_ADDRESS matches ADMIN_WALLET! ' +
      'Payment and admin wallets MUST be different addresses.'
    );
  }
}

// ─── Core validation runner ────────────────────────────────────────────────────

interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Run validation for a named set of env rules.
 * Returns errors (blocking) and warnings (non-blocking) lists.
 */
function runRules(rules: EnvRule[], errors: string[], warnings: string[]): void {
  for (const rule of rules) {
    const value = process.env[rule.key];
    if (!value || value.trim() === '') {
      const msg = `  ${rule.optional ? '⚠️ ' : '❌'} ${rule.key} — ${rule.description} (missing${rule.hint ? ` — hint: ${rule.hint}` : ''})`;
      if (rule.optional) {
        warnings.push(msg);
      } else {
        errors.push(msg);
      }
      continue;
    }
    if (rule.validate && !rule.validate(value.trim())) {
      const msg = `  ❌ ${rule.key} — ${rule.description} (invalid${rule.hint ? ` — ${rule.hint}` : ''})`;
      errors.push(msg);
    }
  }
}

// ─── Per-service validators ────────────────────────────────────────────────────

/** Validate vars required by the x402 Express payment server. */
export function validateX402ServerEnv(): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  runRules(X402_SERVER_VARS, errors, warnings);
  return { valid: errors.length === 0, errors, warnings };
}

/** Validate vars required by the trading engine. */
export function validateTradingEngineEnv(): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  runRules(TRADING_ENGINE_VARS, errors, warnings);
  validateWalletIsolation(errors);
  return { valid: errors.length === 0, errors, warnings };
}

/** Validate vars required by the social engine. */
export function validateSocialEngineEnv(): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  runRules(SOCIAL_ENGINE_VARS, errors, warnings);
  return { valid: errors.length === 0, errors, warnings };
}

/** Validate vars required by the ML pipeline. */
export function validateMlPipelineEnv(): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  runRules(ML_PIPELINE_VARS, errors, warnings);
  return { valid: errors.length === 0, errors, warnings };
}

/** Validate vars required by the Next.js frontend. */
export function validateFrontendEnv(): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  runRules(FRONTEND_VARS, errors, warnings);
  return { valid: errors.length === 0, errors, warnings };
}

// ─── Master validator ──────────────────────────────────────────────────────────

/**
 * Validate ALL services' environment variables in one shot. 🦞
 *
 * Logs a formatted report and throws if any critical var is missing or invalid.
 * Call from deploy scripts or app startup for fail-fast config checking.
 *
 * @example
 * import { validateAllEnv } from '@/lib/env-validator-unified';
 * validateAllEnv(); // throws on first critical failure
 */
export function validateAllEnv(): void {
  const allErrors: string[] = [];
  const allWarnings: string[] = [];

  const services: Array<{ name: string; rules: EnvRule[] }> = [
    { name: 'x402-server', rules: X402_SERVER_VARS },
    { name: 'trading-engine', rules: TRADING_ENGINE_VARS },
    { name: 'social-engine', rules: SOCIAL_ENGINE_VARS },
    { name: 'ml-pipeline', rules: ML_PIPELINE_VARS },
    { name: 'frontend', rules: FRONTEND_VARS },
  ];

  for (const service of services) {
    const errors: string[] = [];
    const warnings: string[] = [];
    runRules(service.rules, errors, warnings);
    if (errors.length > 0) {
      allErrors.push(`\n  [${service.name}]`);
      allErrors.push(...errors);
    }
    if (warnings.length > 0) {
      allWarnings.push(`\n  [${service.name}]`);
      allWarnings.push(...warnings);
    }
  }

  // Wallet isolation check — cross-service concern
  validateWalletIsolation(allErrors);

  if (allWarnings.length > 0) {
    console.warn('🟡 Env validation — optional vars not set (some features will be limited):');
    allWarnings.forEach((w) => console.warn(w));
  }

  if (allErrors.length > 0) {
    const msg = [
      '',
      '══════════════════════════════════════════════════════════════',
      '❌  ENV VALIDATION FAILED — Missing or invalid environment variables:',
      ...allErrors,
      '',
      '  Set these in your .env file before deploying.',
      '  See .env.example for the full list of required variables.',
      '  Yo fam — fix your config before you ship 🟦',
      '══════════════════════════════════════════════════════════════',
      '',
    ].join('\n');
    throw new Error(msg);
  }

  const totalChecked = services.reduce((n, s) => n + s.rules.length, 0);
  console.log(`🛡️  Unified env validation passed — ${totalChecked} vars checked across ${services.length} services. LFG 🚀`);
}

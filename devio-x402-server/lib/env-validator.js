/**
 * 🛡️ Startup Environment Validator
 *
 * Validates all required environment variables before the server starts.
 * Fails fast with clear error messages listing ALL missing/invalid vars.
 *
 * Categories:
 *   CRITICAL — server will not start without these
 *   WARNING  — server starts, but a feature will be disabled
 */

/** Regex for a valid Ethereum address (0x + 40 hex chars). */
const ETH_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;

/** Regex for a valid URL (http or https). */
const URL_RE = /^https?:\/\/.+/;

/** @typedef {{ key: string, description: string, validate?: (v: string) => boolean, hint?: string }} EnvRule */

/** @type {EnvRule[]} */
const CRITICAL_VARS = [
  {
    key: 'X402_PAYMENT_ADDRESS',
    description: 'Payment recipient wallet address',
    validate: (v) => ETH_ADDRESS_RE.test(v),
    hint: 'Must be a valid Ethereum address (0x followed by 40 hex characters)',
  },
  {
    key: 'ADMIN_WALLET',
    description: 'Admin wallet address for privileged operations',
    validate: (v) => ETH_ADDRESS_RE.test(v),
    hint: 'Must be a valid Ethereum address (0x followed by 40 hex characters)',
  },
  {
    key: 'OPENAI_API_KEY',
    description: 'OpenAI API key for LLM features',
    validate: (v) => v.startsWith('sk-'),
    hint: 'Must start with sk-',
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
    validate: (v) => URL_RE.test(v),
    hint: 'Must be a valid http/https URL',
  },
];

/**
 * At least one of these auth secret vars must be present and ≥ 32 chars.
 * We check both since different parts of the codebase may use either name.
 */
const AUTH_SECRET_KEYS = ['JWT_SECRET', 'SESSION_SECRET'];

/** @type {EnvRule[]} */
const WARNING_VARS = [
  { key: 'TWITTER_API_KEY',      description: 'Twitter API key — social engine posting will be disabled' },
  { key: 'TWITTER_API_SECRET',   description: 'Twitter API secret — social engine posting will be disabled' },
  { key: 'FARCASTER_MNEMONIC',   description: 'Farcaster mnemonic — Farcaster posting will be disabled' },
  { key: 'COINBASE_API_KEY',     description: 'Coinbase CDP API key — CDP features will be disabled' },
  { key: 'DATADOG_API_KEY',      description: 'Datadog API key — monitoring will be disabled' },
];

/**
 * Validate all required environment variables.
 * Throws a descriptive Error listing every missing/invalid var if any critical var fails.
 * Logs warnings for optional vars that are absent.
 */
export function validateEnv() {
  const errors = [];
  const warnings = [];

  // --- Critical vars ---
  for (const rule of CRITICAL_VARS) {
    const value = process.env[rule.key];
    if (!value || value.trim() === '') {
      errors.push(`  ❌ ${rule.key} — ${rule.description} (missing)`);
      continue;
    }
    if (rule.validate && !rule.validate(value.trim())) {
      errors.push(`  ❌ ${rule.key} — ${rule.description} (invalid: ${rule.hint})`);
    }
  }

  // --- Auth secret: at least one must exist and be ≥ 32 chars ---
  const authSecret = AUTH_SECRET_KEYS.map((k) => process.env[k]).find((v) => v && v.length >= 32);
  if (!authSecret) {
    errors.push(
      `  ❌ ${AUTH_SECRET_KEYS.join(' or ')} — Auth secret is required and must be at least 32 characters`
    );
  }

  // --- Warning vars ---
  for (const rule of WARNING_VARS) {
    const value = process.env[rule.key];
    if (!value || value.trim() === '') {
      warnings.push(`  ⚠️  ${rule.key} — ${rule.description}`);
    }
  }

  // --- Log warnings ---
  if (warnings.length > 0) {
    console.warn('🛡️  Env validation — optional vars not set (features will be limited):');
    warnings.forEach((w) => console.warn(w));
  }

  // --- Fail fast on critical errors ---
  if (errors.length > 0) {
    const msg = [
      '',
      '══════════════════════════════════════════════════',
      '❌  STARTUP FAILED — Missing or invalid environment variables:',
      ...errors,
      '',
      '  Set these in your .env file before starting the server.',
      '  See .env.example for the full list of required variables.',
      '══════════════════════════════════════════════════',
      '',
    ].join('\n');
    throw new Error(msg);
  }

  const validatedCount = CRITICAL_VARS.length + 1; // +1 for auth secret check
  console.log(`🛡️  Env validation passed — ${validatedCount} critical vars verified. 🚀`);
}

/**
 * 🛡️ Unified Environment Validator
 *
 * Validates ALL required environment variables across every D0xedDev service
 * (frontend, x402 server, trading engine, social engine, ML pipeline, monitoring).
 *
 * Use this at startup to fail fast with clear, actionable error messages
 * instead of discovering a missing var buried in a 3am stack trace. 😎
 *
 * Categories:
 *   CRITICAL — the process WILL NOT start without these
 *   WARNING  — the process starts, but a feature/service will be degraded
 */

// ─── Types ────────────────────────────────────────────────────────────────────

interface EnvRule {
  key: string;
  description: string;
  validate?: (value: string) => boolean;
  hint?: string;
}

// ─── Regex helpers ────────────────────────────────────────────────────────────

const ETH_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const URL_RE = /^https?:\/\/.+/;
const PG_URL_RE = /^postgres(?:ql)?:\/\/.+/;

// ─── Critical vars (all services) ─────────────────────────────────────────────

/**
 * x402 payment server — must be present for the Express API to start.
 */
const X402_SERVER_CRITICAL: EnvRule[] = [
  {
    key: 'X402_PAYMENT_ADDRESS',
    description: 'x402 payment recipient wallet address',
    validate: (v) => ETH_ADDRESS_RE.test(v),
    hint: 'Must be a valid Ethereum address (0x + 40 hex chars)',
  },
  {
    key: 'ADMIN_WALLET',
    description: 'Admin wallet address for privileged operations',
    validate: (v) => ETH_ADDRESS_RE.test(v),
    hint: 'Must be a valid Ethereum address (0x + 40 hex chars)',
  },
  {
    key: 'DATABASE_URL',
    description: 'PostgreSQL connection string for Prisma',
    validate: (v) => PG_URL_RE.test(v),
    hint: 'Must start with postgres:// or postgresql://',
  },
  {
    key: 'BASE_RPC_URL',
    description: 'Base L2 RPC endpoint',
    validate: (v) => URL_RE.test(v),
    hint: 'Must be a valid http/https URL',
  },
];

/**
 * LLM / AI — at least one LLM provider key is required for agent features.
 * The production fallback chain is: ollama → groq → openrouter → xai
 * Ollama is local and keyless; at least one cloud key is required.
 */
const LLM_WARNING: EnvRule[] = [
  {
    key: 'OPENROUTER_API_KEY',
    description: 'OpenRouter API key — cheap LLM fallback ($0.14/M tokens) disabled',
    hint: 'Get key at https://openrouter.ai/keys',
  },
  {
    key: 'GROQ_API_KEY',
    description: 'Groq API key — free cloud LLM tier disabled',
    validate: (v) => /^gsk_/.test(v),
    hint: 'Must start with gsk_ — get key at https://console.groq.com/keys',
  },
  {
    key: 'XAI_API_KEY',
    description: 'XAI/Grok API key — premium LLM fallback disabled',
    hint: 'Get key at https://x.ai/api',
  },
  {
    key: 'OPENAI_API_KEY',
    description: 'OpenAI API key — OpenAI LLM features disabled',
    validate: (v) => /^(sk-|org-|proj-)/.test(v),
    hint: 'Must start with sk-, org-, or proj-',
  },
];

/**
 * Trading engine — required when the trading engine PM2 process is active.
 */
const TRADING_ENGINE_CRITICAL: EnvRule[] = [
  {
    key: 'TRADING_WALLET_PRIVATE_KEY',
    description: 'Private key for the isolated trading wallet',
    validate: (v) => /^(0x)?[a-fA-F0-9]{64}$/.test(v),
    hint: 'Must be a 64-char hex string (with or without 0x prefix)',
  },
  {
    key: 'ALCHEMY_API_KEY',
    description: 'Alchemy API key for Base Mainnet RPC',
    validate: (v) => v.length > 0,
    hint: 'Must be a non-empty string',
  },
];

// ─── Warning vars (optional / feature-gated) ──────────────────────────────────

/**
 * Auth secret — at least one of these must be present and ≥ 32 chars.
 */
const AUTH_SECRET_KEYS = ['JWT_SECRET', 'SESSION_SECRET'];

/**
 * Social engine — optional; posting is disabled when absent.
 */
const SOCIAL_WARNING: EnvRule[] = [
  { key: 'TWITTER_API_KEY',         description: 'Twitter API key — social posting disabled' },
  { key: 'TWITTER_API_SECRET',      description: 'Twitter API secret — social posting disabled' },
  { key: 'TWITTER_ACCESS_TOKEN',    description: 'Twitter access token — social posting disabled' },
  { key: 'TWITTER_ACCESS_SECRET',   description: 'Twitter access secret — social posting disabled' },
  { key: 'FARCASTER_MNEMONIC',      description: 'Farcaster mnemonic — Farcaster posting disabled' },
];

/**
 * ML pipeline — optional; inference falls back to heuristics when absent.
 */
const ML_WARNING: EnvRule[] = [
  { key: 'PYTHON_PATH',  description: 'Python interpreter path — ML pipeline disabled' },
  { key: 'MODEL_PATH',   description: 'Trained model file path — ML inference disabled' },
];

/**
 * Monitoring — optional; errors still surface in logs, just without Sentry aggregation.
 */
const MONITORING_WARNING: EnvRule[] = [
  { key: 'SENTRY_DSN',              description: 'Sentry DSN — error tracking disabled' },
  { key: 'SENTRY_DSN_SERVER',       description: 'Sentry DSN (server) — server error tracking disabled' },
  { key: 'NEXT_PUBLIC_SENTRY_DSN',  description: 'Sentry DSN (frontend) — frontend error tracking disabled' },
];

/**
 * Coinbase CDP — optional; CDP-specific features disabled when absent.
 */
const CDP_WARNING: EnvRule[] = [
  { key: 'COINBASE_API_KEY',    description: 'Coinbase CDP API key — CDP features disabled' },
  { key: 'COINBASE_API_SECRET', description: 'Coinbase CDP API secret — CDP features disabled' },
];

/**
 * Supabase — optional; Supabase-backed features disabled when absent.
 */
const SUPABASE_WARNING: EnvRule[] = [
  {
    key: 'SUPABASE_URL',
    description: 'Supabase project URL — Supabase features disabled',
    validate: (v) => URL_RE.test(v),
    hint: 'Must be a valid https:// URL (e.g. https://your-project.supabase.co)',
  },
  {
    key: 'SUPABASE_SERVICE_ROLE_KEY',
    description: 'Supabase service role key — Supabase server features disabled',
    validate: (v) => /^sbp_/.test(v),
    hint: 'Must start with sbp_ — get from Supabase dashboard → Settings → API',
  },
];

/** Minimum length for auth secrets to be considered valid. */
const MIN_AUTH_SECRET_LENGTH = 32;

// ─── Validation logic ─────────────────────────────────────────────────────────

function checkRules(rules: EnvRule[], errors: string[]): void {
  for (const rule of rules) {
    const value = process.env[rule.key];
    if (!value || value.trim() === '') {
      errors.push(`  ❌ ${rule.key} — ${rule.description} (missing)`);
      continue;
    }
    if (rule.validate && !rule.validate(value.trim())) {
      errors.push(`  ❌ ${rule.key} — ${rule.description} (invalid: ${rule.hint})`);
    }
  }
}

function checkWarnings(rules: EnvRule[], warnings: string[]): void {
  for (const rule of rules) {
    const value = process.env[rule.key];
    if (!value || value.trim() === '') {
      warnings.push(`  ⚠️  ${rule.key} — ${rule.description}`);
    } else if (rule.validate && !rule.validate(value.trim())) {
      warnings.push(`  ⚠️  ${rule.key} — ${rule.description} (set but invalid: ${rule.hint})`);
    }
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

export interface ValidateEnvOptions {
  /**
   * When true, also validate trading engine vars (TRADING_WALLET_PRIVATE_KEY, ALCHEMY_API_KEY).
   * Set this for the trading-engine PM2 process, not for the x402 server.
   * @default false
   */
  includeTradingEngine?: boolean;
}

/**
 * Validate all required environment variables for the D0xedDev platform.
 *
 * Throws a descriptive Error listing every missing/invalid CRITICAL var.
 * Logs warnings for optional vars that are absent.
 *
 * @example
 * // In devio-x402-server/index.js (already covers x402 vars via env-validator.js)
 * import { validateEnvUnified } from '../../lib/env-validator-unified.js';
 * validateEnvUnified();
 *
 * @example
 * // In the trading engine startup
 * import { validateEnvUnified } from '../../../lib/env-validator-unified.js';
 * validateEnvUnified({ includeTradingEngine: true });
 */
export function validateEnvUnified(options: ValidateEnvOptions = {}): void {
  const { includeTradingEngine = false } = options;

  const errors: string[] = [];
  const warnings: string[] = [];

  // --- Critical checks ---
  checkRules(X402_SERVER_CRITICAL, errors);

  // LLM keys are warnings (Ollama is keyless), but warn if NO cloud key is set
  checkWarnings(LLM_WARNING, warnings);

  if (includeTradingEngine) {
    checkRules(TRADING_ENGINE_CRITICAL, errors);

    // Trading wallet must NOT equal payment or admin wallet (wallet isolation).
    const tradingKey = process.env.TRADING_WALLET_PRIVATE_KEY;
    if (tradingKey) {
      // We can't derive the address without ethers, so just warn to run the
      // runtime check in trading-engine.ts instead of duplicating ethers here.
      const paymentAddress = process.env.X402_PAYMENT_ADDRESS ?? '';
      const adminAddress = process.env.ADMIN_WALLET ?? '';
      if (!paymentAddress || !adminAddress) {
        warnings.push(
          '  ⚠️  TRADING_WALLET_PRIVATE_KEY is set but X402_PAYMENT_ADDRESS / ADMIN_WALLET are ' +
          'missing — cannot verify wallet isolation. The trading engine will perform this check at runtime.',
        );
      }
    }
  }

  // --- Auth secret: at least one must exist and be ≥ MIN_AUTH_SECRET_LENGTH chars ---
  const authSecret = AUTH_SECRET_KEYS
    .map((k) => process.env[k])
    .find((v) => v && v.length >= MIN_AUTH_SECRET_LENGTH);
  if (!authSecret) {
    errors.push(
      `  ❌ ${AUTH_SECRET_KEYS.join(' or ')} — Auth secret required and must be ≥ ${MIN_AUTH_SECRET_LENGTH} characters`,
    );
  }

  // --- Warning checks ---
  checkWarnings(SOCIAL_WARNING, warnings);
  checkWarnings(ML_WARNING, warnings);
  checkWarnings(MONITORING_WARNING, warnings);
  checkWarnings(CDP_WARNING, warnings);
  checkWarnings(SUPABASE_WARNING, warnings);

  // --- Log warnings (non-fatal) ---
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
      '  Set these in your .env file before starting.',
      '  See .env.example for the full list of required variables.',
      '══════════════════════════════════════════════════',
      '',
    ].join('\n');
    throw new Error(msg);
  }

  const criticalCount =
    X402_SERVER_CRITICAL.length +
    (includeTradingEngine ? TRADING_ENGINE_CRITICAL.length : 0) +
    1; // +1 for auth secret check

  console.log(`🛡️  Unified env validation passed — ${criticalCount} critical vars verified. 🚀`);
}

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { validateEnv } from '../lib/env-validator.js';

const ORIGINAL_ENV = { ...process.env };

function resetEnv(overrides: Record<string, string> = {}) {
  process.env = { ...ORIGINAL_ENV };
  for (const key of Object.keys(process.env)) {
    if (
      key === 'X402_PAYMENT_ADDRESS'
      || key === 'ADMIN_WALLET'
      || key === 'OPENAI_API_KEY'
      || key === 'DATABASE_URL'
      || key === 'BASE_RPC_URL'
      || key === 'JWT_SECRET'
      || key === 'SESSION_SECRET'
      || key === 'XAI_API_KEY'
      || key === 'OPENROUTER_API_KEY'
      || key === 'ANTHROPIC_API_KEY'
      || key === 'GROQ_API_KEY'
      || key === 'GEMINI_API_KEY'
      || key === 'OLLAMA_BASE_URL'
    ) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, overrides);
}

const baseEnv = {
  X402_PAYMENT_ADDRESS: '0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e',
  ADMIN_WALLET: '0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e',
  DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:5432/d0xeddev?schema=public',
  BASE_RPC_URL: 'https://base-mainnet.g.alchemy.com/v2/test',
  SESSION_SECRET: '0123456789abcdef0123456789abcdef',
};

describe('validateEnv', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...ORIGINAL_ENV };
  });

  it('passes without OPENAI_API_KEY when another LLM provider is configured', () => {
    resetEnv({ ...baseEnv, GEMINI_API_KEY: 'gemini-test-key' });
    expect(() => validateEnv()).not.toThrow();
  });

  it('warns but does not block when no LLM provider is configured', () => {
    resetEnv(baseEnv);
    expect(() => validateEnv()).not.toThrow();
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining('No LLM provider configured'),
    );
  });

  it('warns but does not block when database url is missing', () => {
    const { DATABASE_URL: _databaseUrl, ...envWithoutDb } = baseEnv;
    resetEnv({ ...envWithoutDb, GEMINI_API_KEY: 'gemini-test-key' });
    expect(() => validateEnv()).not.toThrow();
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining('DATABASE_URL'),
    );
  });
});

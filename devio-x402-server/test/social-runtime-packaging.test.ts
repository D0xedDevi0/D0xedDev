import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';

const testDir = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(testDir, '../..');
const socialEngineDir = resolve(repoRoot, 'skills/social-engine');
const socialScriptsDir = resolve(socialEngineDir, 'scripts');

describe('social runtime packaging contract', () => {
  it('ships JavaScript modules required by the production x402 social status controls', async () => {
    const requiredModules = [
      {
        path: resolve(socialScriptsDir, 'kill-switch.js'),
        expectedExports: ['killSwitch', 'kill', 'revive', 'isKilled', 'getStatus'],
      },
      {
        path: resolve(socialScriptsDir, 'circuit-breaker.js'),
        expectedExports: ['circuitBreaker', 'recordBlock', 'recordSuccess', 'isTripped', 'getStatus', 'reset'],
      },
    ];

    for (const requiredModule of requiredModules) {
      expect(
        existsSync(requiredModule.path),
        `${requiredModule.path} should exist for plain node status-control runtime imports`,
      ).toBe(true);
      const importedModule = await import(requiredModule.path);
      for (const exportName of requiredModule.expectedExports) {
        expect(importedModule, `${requiredModule.path} should export ${exportName}`).toHaveProperty(exportName);
      }
    }
  });

  it('declares the social runtime script directory as ESM for warning-free Node imports', () => {
    const packageJson = JSON.parse(readFileSync(resolve(socialEngineDir, 'package.json'), 'utf-8'));
    expect(packageJson.type).toBe('module');
  });
});

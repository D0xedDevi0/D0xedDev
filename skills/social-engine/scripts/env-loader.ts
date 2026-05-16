import { existsSync } from 'fs';
import { resolve } from 'path';
import { config as loadDotenv } from 'dotenv';

export function loadRuntimeEnv(cwd = process.cwd()): string[] {
  const candidates = [
    resolve(cwd, '.env'),
    resolve(cwd, '../.env'),
    '/root/.hermes/docker-data/D0XEDDEV/.env',
    '/root/.hermes/docker-data/.env',
    '/opt/data/D0XEDDEV/.env',
    '/opt/data/.env',
  ];

  const loaded: string[] = [];
  for (const envPath of candidates) {
    if (!existsSync(envPath)) continue;
    const result = loadDotenv({ path: envPath, override: false });
    if (!result.error) loaded.push(envPath);
  }
  return loaded;
}

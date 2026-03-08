/**
 * Global test setup — loads .env.test so that env vars are available
 * before any module is imported by the test suite.
 *
 * Runs once per vitest worker via `setupFiles` in vitest.config.js.
 */
import { config } from 'dotenv';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

// Load test environment variables. override: false means env vars already set
// in the process (e.g. CI_* secrets injected by GitHub Actions) take precedence.
// All variables in .env.test are dummy/test-only values and are never real
// credentials — the file is safe to commit to source control.
config({ path: resolve(__dirname, '../../.env.test'), override: false });

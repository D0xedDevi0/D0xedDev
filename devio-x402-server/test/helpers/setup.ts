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

// Load test environment variables. Override=false so that vars already
// set in the process (e.g. in CI) take precedence over .env.test values.
config({ path: resolve(__dirname, '../../.env.test'), override: false });

import { loadRuntimeEnv } from './env-loader.js';
loadRuntimeEnv();
import { postTweet } from './twitter-client.js';
import { resolveTwitterEnv } from './social-runtime.js';

const [, , ...rest] = process.argv;
const text = rest.join(' ').trim();
if (!text) {
  console.error('No text supplied');
  process.exit(1);
}

const env = resolveTwitterEnv();
const dryRun = process.env.SOCIAL_DRY_RUN !== 'false';
console.log('[diag] writeConfigured:', !!(env.apiKey && env.accessToken));
console.log('[diag] dryRun:', dryRun);
console.log('[diag] approved:', process.env.SOCIAL_LIVE_POSTING_APPROVED === 'APPROVE EXECUTION');
console.log(`[diag] text(${text.length}): "${text}"`);

postTweet(text)
  .then((r) => {
    console.log(`[done] id=${r.id} dryRun=${r.dryRun}`);
    if (!r.dryRun) console.log(`[view] https://x.com/i/status/${r.id}`);
  })
  .catch((e) => {
    console.error('[fail]', (e && e.message) || e);
    process.exit(1);
  });

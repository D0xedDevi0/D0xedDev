import { config } from 'dotenv';
config({ path: '/data/.openclaw/workspace/.env' });
console.log("DRY_RUN:", process.env.SOCIAL_DRY_RUN);

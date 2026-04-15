import * as fs from 'fs';

const p = '/data/.openclaw/workspace/lib/persona-loader.ts';
let code = fs.readFileSync(p, 'utf-8');

code = code.replace(
  'return `You are Devio. Craft a reply to this tweet in your voice.',
  'return `You are Devio. Craft a reply to this tweet in your voice.\n\nCRITICAL: Do NOT ask generic questions like "what are you building?" every time. Dive deep into the specific topic they brought up. If they mention a ticker, provide analysis or insight on it using the Context provided.'
);

fs.writeFileSync(p, code);

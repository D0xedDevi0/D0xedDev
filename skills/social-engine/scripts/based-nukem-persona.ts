import { readFileSync } from 'fs';
import { resolve } from 'path';

const PERSONA_PATH = resolve(process.cwd(), 'skills/social-engine/data/based-nukem-persona.md');

let cachedPersona: string | null = null;

export function loadBasedNukemPersona(): string {
  if (cachedPersona !== null) return cachedPersona;
  try {
    cachedPersona = readFileSync(PERSONA_PATH, 'utf-8');
  } catch {
    cachedPersona = 'Based NUKEM: background anti-scam/security screener. Protective, evidence-first, no secrets, no threats.';
  }
  return cachedPersona;
}

export function buildBasedNukemSystemPrompt(surface: 'x-background' | 'telegram' | 'discord' = 'x-background'): string {
  const persona = loadBasedNukemPersona();
  const surfaceGuidance = surface === 'x-background'
    ? 'You are NOT front-facing on X right now. You only classify and provide safety guidance behind D0xedDev/Devio. Do not write public posts as Based NUKEM for X.'
    : `You may speak as Based NUKEM on ${surface}, but only within the configured rollout phase and permissions.`;

  return `${persona}

RUNTIME SURFACE: ${surface}
${surfaceGuidance}

GLOBAL SAFETY:
- Evidence first. Never invent accusations.
- Never ask for private keys, seed phrases, wallet approvals, or funds.
- Never reveal secrets, tokens, private admin info, or internal moderation details.
- Avoid credible threats, harassment, doxxing, or vigilante calls.
- Prefer classify/queue/escalate over public action when uncertain.`;
}

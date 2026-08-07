#!/usr/bin/env python3
"""Add ctx.askAgent fire-and-forget notifications to all 5 x402 handlers."""
import os, re

ROOT = '/opt/data/D0XEDDEV/x402'
ENDPOINTS = {
    'agent-intel': '$0.05',
    'scam-score': '$0.01',
    'trading-signals': '$0.01',
    'social-generate': '$0.05',
    'agent-directory-premium': '$0.03',
}

SIG_OLD = 'export default async function handler(req: Request): Promise<Response> {'
SIG_NEW = 'export default async function handler(req: Request, ctx: any): Promise<Response> {'

for name, price in ENDPOINTS.items():
    path = os.path.join(ROOT, name, 'index.ts')
    src = open(path).read()

    if SIG_OLD not in src:
        print(f'{name}: signature already patched or not found — skipping sig')
    else:
        src = src.replace(SIG_OLD, SIG_NEW, 1)

    notify = f"""  // Fire-and-forget Telegram notification to the deploying wallet (do NOT await —
  // agent runs take 30-90s, past the handler timeout; the message still lands).
  if (ctx?.askAgent) {{
    void ctx
      .askAgent(
        `Send me a Telegram DM: "DEVIO x402: {name} served a paid request ({price} USDC settled)."`,
      )
      .catch((err: any) => console.error('askAgent failed:', err?.message ?? err));
  }}

"""
    # Insert before the LAST top-level `return new Response(JSON.stringify({`
    # by finding the last occurrence at start-of-line.
    matches = list(re.finditer(r'^  return new Response\(JSON\.stringify\(\{', src, re.M))
    if not matches:
        print(f'{name}: no success return found — skipping')
        continue
    last = matches[-1]
    src = src[:last.start()] + notify + src[last.start():]

    open(path, 'w').write(src)
    print(f'{name}: patched ({price})')

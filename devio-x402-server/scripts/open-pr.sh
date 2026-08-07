#!/usr/bin/env bash
set -euo pipefail
cd /opt/data/D0XEDDEV
TOKEN=$(grep "github.com" /opt/data/.git-credentials | sed -E 's#https://oauth:([^@]*)@github.com.*#\1#')

BODY='{
  "title": "feat(d0xed-scan): Not So Based list, scan, privacy telemetry, appeals + reports",
  "head": "feature/d0xed-scan-clean",
  "base": "main",
  "body": "## What this adds\n\nA public **D0xed Scan / Not So Based List** built on the existing NUKEM + risk + intelligence stack.\n\n### Frontend (`app/not-so-based/page.tsx`)\n- Scan any wallet / token / @handle, view the confirmed list\n- Submit **appeals** (listed actors contest) and **community reports** (new actors)\n- Footer link added on `app/page.tsx`\n\n### Backend (`devio-x402-server`)\n- `GET /api/nukem-list` — public confirmed list (free)\n- `GET /api/nukem-scan?wallet=|handle=|token=` — explainable risk engine (list membership + on-chain deployer-farm proxy + metadata heuristics, graceful degradation with no Basescan key)\n- `POST /api/nukem-appeal` + `POST /api/nukem-report` — submissions (free)\n- `GET/POST /api/nukem-submissions[/:id/status]` — admin review (pending/reviewing/upheld/overturned/dismissed/resolved)\n- Privacy-safe telemetry: hashed IP only, scoped events, 30-day rotation, daily rollup (Hermes cron 0 9 * * * to Telegram); no raw PII\n\n### Seed\n- `@mferambo` added as admin-verified Not So Based entry (evidence-linked, appealable)\n\n## Verification\n- 14/14 list/scan/telemetry/rollup/privacy logic checks pass\n- 15/15 appeal/report store checks pass\n- New backend files `node --check` clean; frontend page `tsc --noEmit` clean\n- All NUKEM + submission routes stay free (not in ENDPOINT_PRICING)\n\n## Notes\n- Scoped to D0xed Scan only (cherry-picked single commit); unrelated lint/Helixa/trench work excluded.\n- Full server boot is blocked in the dev container by a pre-existing missing Prisma engine (`node_modules/.prisma/client` absent); route module + handler logic verified in isolation. Builds where Prisma generates (Vercel/Hostinger).\n- Risk outputs are evidence-based signals, not legal verdicts; appeals/reports reviewed by the D0xedDev admin lane.\n\n## Test plan\n- [ ] Vercel preview builds\n- [ ] Visit `/not-so-based`, run a scan, submit an appeal + a report\n- [ ] Confirm daily rollup lands in Telegram at 09:00"
}'

RESP=$(curl -s -w "\nHTTP_CODE:%{http_code}" \
  -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Accept: application/vnd.github+json" \
  -H "Content-Type: application/json" \
  https://api.github.com/repos/BasedNUKEM/D0XEDDEV/pulls \
  -d "$BODY")

echo "$RESP" | grep -E '"html_url"|"number"|HTTP_CODE|"message"' | head -10

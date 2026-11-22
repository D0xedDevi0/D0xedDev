# D0xedDev: first-visit review and pilot sequence

## Direction

Keep the cinematic D0xedDev identity. Make the useful action immediate. Studio is the product, Docs are the integration lane, and the terminal intro is an optional brand experience. The first thing a builder can complete is private: draft a build or make a portable receipt. A reviewer should land directly on verification, not fill the draft form.

## What we checked

- Public HTTP matrix: home, Studio, Developers, API Docs, Tasks, Not So Based, Social, sitemap and robots served successfully; a made-up path returned 404. `/privacy` and `/terms` also returned 404, and the audited navigation contained no matching links. This is a trust/content follow-up, not a soft 404 or legal conclusion.
- Fresh Chromium contexts at 390 and 1440 px across the seven product pages: no document overflow or captured page errors in those samples. Initial captures on several routes showed the full-screen boot, not the product. The source accounted for a 4.2 s timer plus a 720 ms exit. DOM coordinates behind that overlay did not represent actionable content until dismissal.
- At 390 px the original Studio evidence section began roughly 1,700 px down the document. No direct jump to it was available from the Studio header. A second mobile screenshot of the rebuilt UI revealed the floating chat overlapping the draft area.
- Public proof: six front-door smoke checks passed; the read-only x402 challenges for task collection and hub data reported `eip155:84532` (Base Sepolia). No payment or live submission was made. The Developers page instead tells readers to fund Base Mainnet; its public ADK link returned 404.
- Not So Based: the public list is working, but the visible scan UI points to a GET that returned 404. GETs to the report/appeal paths returned 404 too; GET is not a POST test, and no submission was sent. Check deployed route contracts before re-enabling or promising those actions.

## First cut

Default visits no longer boot or hide the main content. Preserve the existing intro on `/?devio-loader-preview`. Studio puts three named paths in the first view: start a private draft, create a receipt, verify a receipt. Keep the chat launcher out of Studio, and preserve the actual receipt format and browser-only data handling.

## Brainstorm and priorities

1. **Fix trust copy before pilot outreach.** Replace the dead ADK CTA with actionable in-site docs. Separate browser-only Studio onboarding from x402 integration, and label payment network by the actual challenge, not a site-wide assumption. Audit curl examples and every advertised paid/free path; do not change billing to match prose. Make Not So Based list-first; keep unsupported scan/report/appeal controls accurately marked or out of the main path until their routes and privacy policy are verified. Create an accurate data-use page after reviewing storage, analytics, uploads and contact obligations.
2. **Run a three-builder pilot around one handoff.** Builder A: new draft → artifact receipt. Builder B: existing-project draft → receipt without wallet or upload. Builder C: start with a receipt and artifact → match → altered copy rejected. Use a clearly synthetic sample pair as an optional practice run. Capture first-click intent, time to completion and whether each person can explain what a match proves. Proposed gate: all three finish their assigned path without coaching; no one mistakes byte matching for authorship, timestamp or anchoring. No pilot invites were sent by this review.
3. **Make empty and failure states earn trust.** Give Tasks a visible distinction between free aggregate and gated detail. Let Social lead with receipts and put internal readiness beneath; show evidence time separately from worker status. Make Not So Based distinguish 'verified list empty' from 'could not load.' Add keyboard, reduced-motion and contrast acceptance on real content and verify social link previews before publishing pilot material.
4. **Follow pilot evidence, not visual novelty.** If receipt handoff is useful but sharing is confusing, add a redacted share preview and recipient instructions. If repeat use is blocked by draft recovery, add local import/restore next. Only then consider signed provenance: separate schema/version, explicit consent, signer identity and a real Mesh backup recovery drill. Leave publishing, spend, auto-fetch of artifact links, escrow and anchoring out of the pilot.

# Phase 10 Monetization Partner Lane Safety Notes

Date: 2026-05-15

## Goal

Turn the existing x402 premium API and sponsorship intake surfaces into a clearer monetization lane without creating paid-promotion risk.

## What changed

- Added a visible x402 endpoint catalog to `/intel` that lists configured paid endpoints from `lib/x402-config.ts`.
- Added explicit sponsor review states:
  - `submitted` — received and waiting for deeper manual context.
  - `screening` — passed basic intake filters; still under manual review.
  - `approved` — cleared for possible collaboration terms; still not endorsement.
  - `rejected` — blocked by safety, legitimacy, or fit concerns.
- Updated sponsorship intake responses to return `reviewState` and safety-first messages.
- Updated public sponsorship copy to state that paid consideration never overrides safety review.
- Updated API docs to document the review-state contract and anti-endorsement posture.

## Safety posture

- x402 payments unlock data/API access only.
- Sponsorship submissions are free intake requests; they do not create automatic promotions.
- Review is not endorsement.
- Approval is discretionary and still requires human/admin review before public promotion.
- High-risk sponsorship submissions are marked `rejected` by the automated intake screen.

## Verification

- `node scripts/test-sponsorship-review-states.mjs` validates sponsorship review-state behavior against mocked Prisma.
- Run root TypeScript/build checks before deployment.

## Remaining human gates

- Configure real x402 mainnet/testnet facilitator credentials if changing payment network.
- Manually approve any sponsor/campaign before public posting.
- Keep paid sponsor language separate from organic D0xedDev voice unless explicitly disclosed.

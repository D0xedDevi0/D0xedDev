import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";

async function main() {
  const page = await readFile("app/social/page.tsx", "utf-8");

  assert.match(
    page,
    /Visual Media/i,
    "public social page should surface the visual media readiness lane",
  );
  assert.match(
    page,
    /visuals24h/i,
    "public social page should label the 24h visual receipt count",
  );
  assert.match(
    page,
    /engineStatus\?\.visualMedia\?\.receiptCount24h/i,
    "public social page should read visual receipt count from sanitized public status",
  );
  assert.match(
    page,
    /provider calls/i,
    "public social page should disclose provider-call safety state",
  );
  assert.match(
    page,
    /upload/i,
    "public social page should disclose upload safety state",
  );
  assert.doesNotMatch(
    page,
    /assetUrl|localPath|promptHash|apiKey/i,
    "public social page must not render private visual receipt fields",
  );
  assert.match(
    page,
    /data-social-proof-review-posture/i,
    "public social page should expose an aggregate review-posture hook",
  );
  assert.match(
    page,
    /data-social-proof-review-chip/i,
    "public social page should render aggregate review-posture chips",
  );
  assert.match(
    page,
    /socialProof\?\.queue\.humanReview/i,
    "public social page should read human-review count from sanitized proof API",
  );
  assert.match(
    page,
    /socialProof\?\.queue\.linkAnalysisRequired/i,
    "public social page should read link-gate count from sanitized proof API",
  );
  assert.match(
    page,
    /socialProof\?\.queue\.mediaReview/i,
    "public social page should read media-review count from sanitized proof API",
  );
  assert.match(
    page,
    /External links stay blocked until provenance is checked/i,
    "public social page should explain link gates without exposing raw URLs",
  );

  console.log("social page visual status copy checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

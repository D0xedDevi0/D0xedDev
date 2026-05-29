import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { ok, match, doesNotMatch, equal } from "node:assert/strict";

const files = {
  page: "app/page.tsx",
  globals: "app/globals.css",
  pkg: "package.json",
  admin: "app/admin/page.tsx",
  adminSocial: "app/admin/social/page.tsx",
};

function sliceBetween(source: string, start: string, end: string) {
  const startIndex = source.indexOf(start);
  ok(startIndex >= 0, `missing start marker: ${start}`);
  const endIndex = source.indexOf(end, startIndex + start.length);
  ok(endIndex >= 0, `missing end marker: ${end}`);
  return source.slice(startIndex, endIndex);
}

async function assertSocialProofRelay() {
  const page = await readFile(files.page, "utf8");
  const globals = await readFile(files.globals, "utf8");
  const pkg = JSON.parse(await readFile(files.pkg, "utf8"));

  const dataSlice = sliceBetween(
    page,
    "const SOCIAL_PROOF_RELAY_BEATS = [",
    "const COMMAND_SPINE_STEPS = [",
  );
  const renderSlice = sliceBetween(
    page,
    "function SocialProofRelaySection()",
    "function CommandSpineSection()",
  );
  const homepageSlice = sliceBetween(
    page,
    "<CommandSpineSection />",
    "{/* ── LATEST SIGNAL CARD ── */}",
  );

  match(
    dataSlice,
    /id:\s*"capture"[\s\S]*id:\s*"verify"[\s\S]*id:\s*"compose"[\s\S]*id:\s*"surface"/,
    "Phase 13 social proof relay must define four ordered deterministic beats",
  );
  equal(
    (dataSlice.match(/id:\s*"/g) ?? []).length,
    4,
    "expected exactly four social proof relay beats",
  );
  for (const required of [
    "capture",
    "verify",
    "compose",
    "surface",
    "22 verified receipts",
    "read-only",
    "public-safe",
    "no live posting",
    "sideEffects=false",
  ]) {
    match(
      dataSlice + renderSlice,
      new RegExp(required.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"),
      `missing required social proof relay copy: ${required}`,
    );
  }

  match(
    renderSlice,
    /data-phase13-social-proof-relay/,
    "missing phase 13 section hook",
  );
  match(
    renderSlice,
    /data-social-proof-relay-stage/,
    "missing social proof stage hook",
  );
  match(
    renderSlice,
    /data-social-proof-relay-beat=\{beat\.id\}/,
    "missing beat hook",
  );
  match(
    renderSlice,
    /data-social-proof-relay-thread/,
    "missing proof thread hook",
  );
  match(
    renderSlice,
    /data-social-proof-relay-terminal/,
    "missing proof terminal hook",
  );
  match(
    renderSlice,
    /SOCIAL_PROOF_RELAY_BEATS\.map/,
    "beats must render from deterministic data array",
  );
  match(
    renderSlice,
    /data-magnetic-target/,
    "cards should preserve premium interaction hooks",
  );
  match(
    renderSlice,
    /data-premium-intensity="0\.2/,
    "cards should use low-intensity magnetic polish",
  );
  match(
    renderSlice,
    /CinematicSection/,
    "section must use the cinematic section primitive",
  );

  match(
    homepageSlice,
    /<SocialProofRelaySection \/>/,
    "homepage must render SocialProofRelaySection after CommandSpineSection",
  );

  const forbidden = [
    /Math\.random\(/,
    /Date\.now\(/,
    /setInterval\(/,
    /fetch\(/,
    /twitter-api/i,
    /xurl/i,
    /sendTweet/i,
    /postTweet/i,
    /writeContract/i,
    /useAccount/i,
    /wallet action/i,
    /payment client/i,
    /transfer\(/i,
    /posted-tweets\.json/i,
    /live-window-receipts\.json/i,
    /social-engine-live/i,
    /canvas/i,
    /webgl/i,
    /three/i,
  ];
  for (const pattern of forbidden) {
    doesNotMatch(
      dataSlice,
      pattern,
      `data slice should not include ${pattern}`,
    );
    doesNotMatch(
      renderSlice,
      pattern,
      `render slice should not include ${pattern}`,
    );
  }

  for (const selector of [
    ".social-proof-relay",
    ".social-proof-relay__stage",
    ".social-proof-relay__thread",
    ".social-proof-relay__beat",
    ".social-proof-relay__terminal",
    ".social-proof-relay__signal",
  ]) {
    match(
      globals,
      new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      `missing CSS selector ${selector}`,
    );
  }
  match(
    globals,
    /@media \(hover: hover\) and \(pointer: fine\)[\s\S]*\.social-proof-relay__beat:hover/,
    "hover polish must be fine-pointer gated",
  );
  match(
    globals,
    /@media \(max-width: 767px\)[\s\S]*\.social-proof-relay/,
    "mobile social proof CSS missing",
  );
  match(
    globals,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.social-proof-relay/,
    "reduced-motion social proof CSS missing",
  );

  equal(
    pkg.scripts?.["test:phase13-social-proof-relay"],
    "npx tsx scripts/test-phase13-social-proof-relay-contract.ts",
    "package.json must expose phase 13 contract script",
  );
}

async function assertAdminIsolation() {
  const admin = existsSync(files.admin)
    ? await readFile(files.admin, "utf8")
    : "";
  const adminSocial = existsSync(files.adminSocial)
    ? await readFile(files.adminSocial, "utf8")
    : "";
  for (const source of [admin, adminSocial]) {
    doesNotMatch(
      source,
      /SocialProofRelaySection|data-phase13-social-proof-relay|social-proof-relay/i,
      "admin routes must not import/render social proof relay section",
    );
  }
}

async function main() {
  await assertSocialProofRelay();
  await assertAdminIsolation();
  console.log("Phase 13 social proof relay contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

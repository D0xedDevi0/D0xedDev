import { readFile } from "node:fs/promises";
import { ok, match, doesNotMatch, equal, deepEqual } from "node:assert/strict";

const pagePath = "app/page.tsx";
const cssPath = "app/globals.css";
const pkgPath = "package.json";
const adminPaths = ["app/admin/page.tsx", "app/admin/social/page.tsx"];

const STATIC_SIDE_EFFECT_PATTERN = new RegExp(
  [
    "fe" + "tch\\(",
    "Date\\.now",
    "Math\\.random",
    "canvas",
    "WebGL",
    "local" + "Storage",
    "session" + "Storage",
  ].join("|"),
  "i",
);
const LIVE_ACTION_PATTERN = new RegExp(
  [
    "post" + "Tweet",
    "send" + "Tweet",
    "create" + "Tweet",
    "sign" + "Message",
    "write" + "Contract",
    "send" + "Transaction",
    "private" + "Key",
    "seed\\s+phrase",
  ].join("|"),
  "i",
);

function sliceBetween(source: string, start: string, end: string) {
  const from = source.indexOf(start);
  ok(from >= 0, `missing start marker ${start}`);
  const to = source.indexOf(end, from + start.length);
  ok(to > from, `missing end marker ${end}`);
  return source.slice(from, to);
}

async function main() {
  const [page, css, pkgText, ...admins] = await Promise.all([
    readFile(pagePath, "utf8"),
    readFile(cssPath, "utf8"),
    readFile(pkgPath, "utf8"),
    ...adminPaths.map((path) => readFile(path, "utf8")),
  ]);
  const pkg = JSON.parse(pkgText);

  match(
    page,
    /const OPERATOR_TRUST_DECK = \[/,
    "missing deterministic operator trust deck data",
  );
  match(
    page,
    /function OperatorTrustDeckSection\(/,
    "missing Phase 18 render function",
  );
  match(
    page,
    /data-phase18-operator-trust-deck/,
    "missing Phase 18 section marker",
  );
  match(
    page,
    /<OperatorTrustDeckSection \/>\s*<LiveOpsHorizonConsoleSection[^>]*\/>/s,
    "Phase 18 must render before Phase 17 console",
  );

  const dataSlice = sliceBetween(
    page,
    "const OPERATOR_TRUST_DECK = [",
    "const LIVE_OPS_HORIZON_CONSOLE_METRICS = [",
  );
  const ids = [...dataSlice.matchAll(/id: "([^"]+)"/g)].map((m) => m[1]);
  equal(ids.length, 4, "Phase 18 must expose exactly four trust cards");
  deepEqual(
    ids,
    ["approval", "receipts", "boundaries", "escalation"],
    "Phase 18 card order changed",
  );

  const sectionSlice = sliceBetween(
    page,
    "function OperatorTrustDeckSection()",
    "function LiveOpsHorizonConsoleSection(",
  );
  for (const hook of [
    "data-operator-trust-deck-stage",
    "data-operator-trust-card",
    "data-operator-trust-ledger",
  ]) {
    match(sectionSlice, new RegExp(hook), `missing browser hook ${hook}`);
  }
  doesNotMatch(
    sectionSlice,
    STATIC_SIDE_EFFECT_PATTERN,
    "Phase 18 must remain static and deterministic",
  );
  doesNotMatch(
    sectionSlice,
    LIVE_ACTION_PATTERN,
    "Phase 18 must not include live posting/signing/payment paths",
  );

  match(css, /\.operator-trust-deck/, "missing operator trust deck CSS");
  match(
    css,
    /@media \(max-width: 767px\)[\s\S]*operator-trust-deck/,
    "missing mobile overflow guardrails",
  );
  match(
    css,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*operator-trust-deck/,
    "missing reduced motion guardrails",
  );

  equal(
    pkg.scripts?.["test:phase18-operator-trust-deck"],
    "npx tsx scripts/test-phase18-operator-trust-deck-contract.ts",
    "missing package script for Phase 18 contract",
  );

  admins.forEach((adminContent, i) => {
    doesNotMatch(
      adminContent,
      /phase18|operator-trust-deck/i,
      `admin file ${adminPaths[i]} must not contain Phase 18 code`,
    );
  });

  console.log("✅ Phase 18 Operator Trust Deck contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

import { readFile } from "node:fs/promises";
import { ok, match, doesNotMatch, equal } from "node:assert/strict";

const pagePath = "app/page.tsx";
const cssPath = "app/globals.css";
const pkgPath = "package.json";
const adminPaths = ["app/admin/page.tsx", "app/admin/social/page.tsx"];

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
    /const TRUST_CUSTODY_LAYERS = \[/,
    "missing deterministic custody data",
  );
  const dataSlice = sliceBetween(
    page,
    "const TRUST_CUSTODY_LAYERS = [",
    "const SOCIAL_PROOF_RELAY_BEATS = [",
  );
  const ids = [...dataSlice.matchAll(/id: "([^"]+)"/g)].map(
    (match) => match[1],
  );
  equal(ids.length, 5, "Phase 14 should render five custody layers");
  equal(
    ids.join("|"),
    "identity|approvals|secrets|payments|runtime",
    "unexpected custody order",
  );
  for (const token of [
    "trust.wallet_anchor",
    "approval.explicit_gate",
    "secrets.never_surface",
    "payments.preview_only",
    "runtime.public_boundary",
  ]) {
    match(
      dataSlice,
      new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      `missing custody signal ${token}`,
    );
  }

  match(
    page,
    /function TrustCustodyLayerSection\(\)/,
    "missing Phase 14 section renderer",
  );
  const renderSlice = sliceBetween(
    page,
    "function TrustCustodyLayerSection()",
    "function SocialProofRelaySection()",
  );
  match(
    renderSlice,
    /data-phase14-trust-custody-layer/,
    "missing section hook",
  );
  match(renderSlice, /data-trust-custody-vault/, "missing vault hook");
  match(
    renderSlice,
    /data-trust-custody-layer=\{layer\.id\}/,
    "missing layer hook",
  );
  match(renderSlice, /data-trust-custody-terminal/, "missing terminal hook");
  match(
    renderSlice,
    /TRUST_CUSTODY_LAYERS\.map/,
    "section must render deterministic layers",
  );
  match(
    renderSlice,
    /sideEffects=false/,
    "section should keep approval posture visible",
  );
  match(
    renderSlice,
    /no private keys/i,
    "section should explicitly avoid private keys",
  );
  doesNotMatch(
    renderSlice,
    /fetch\(|twitter-api-v2|xurl|postTweet|sendTweet|createWalletClient|signMessage|writeContract|paymentMiddleware|x402Client|Date\.now|Math\.random|canvas|webgl|three/i,
    "Phase 14 render slice must stay static and side-effect free",
  );

  const routeSlice = sliceBetween(
    page,
    "<SocialProofRelaySection />",
    "{/* ── LATEST SIGNAL CARD ── */}",
  );
  match(
    routeSlice,
    /<TrustCustodyLayerSection \/>/,
    "Phase 14 must sit after SocialProofRelaySection",
  );

  match(css, /\.trust-custody-layer\s*\{/, "missing section CSS");
  for (const cls of ["stage", "vault", "layers", "card", "terminal", "sigil"]) {
    match(
      css,
      new RegExp(`\\.trust-custody-layer__${cls}`),
      `missing ${cls} CSS`,
    );
  }
  match(
    css,
    /@media \(max-width: 820px\)[\s\S]*trust-custody-layer/,
    "missing mobile CSS",
  );
  match(
    css,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*trust-custody-layer/,
    "missing reduced-motion CSS",
  );
  match(
    css,
    /@media \(hover: hover\) and \(pointer: fine\)[\s\S]*trust-custody-layer/,
    "hover polish must be fine-pointer gated",
  );

  for (const admin of admins) {
    doesNotMatch(
      admin,
      /TrustCustodyLayerSection|data-phase14-trust-custody-layer|trust-custody-layer/,
      "admin route must not import/render Phase 14",
    );
  }

  equal(
    pkg.scripts["test:phase14-trust-custody-layer"],
    "npx tsx scripts/test-phase14-trust-custody-layer-contract.ts",
    "missing package script",
  );

  console.log("Phase 14 trust custody layer contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

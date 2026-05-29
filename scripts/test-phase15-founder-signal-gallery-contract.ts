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
    /const FOUNDER_SIGNAL_GALLERY = \[/,
    "missing deterministic founder gallery data",
  );
  const dataSlice = sliceBetween(
    page,
    "const FOUNDER_SIGNAL_GALLERY = [",
    "const TRUST_CUSTODY_LAYERS = [",
  );
  const ids = [...dataSlice.matchAll(/id: "([^"]+)"/g)].map(
    (match) => match[1],
  );
  equal(ids.length, 5, "Phase 15 should render five founder signal tiles");
  equal(
    ids.join("|"),
    "cody|devio|scott|reina|based-chads",
    "unexpected founder signal order",
  );
  for (const token of [
    "origin.based_nukem",
    "devio.co_creator",
    "ops.scott_admin",
    "relay.reina_builder",
    "culture.based_chads",
  ]) {
    match(
      dataSlice,
      new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      `missing founder signal ${token}`,
    );
  }
  doesNotMatch(
    dataSlice,
    /telegram:\s*"@|discord|wallet|phone|email|private|secret|admin contact/i,
    "public founder gallery data must avoid private contact details",
  );

  match(
    page,
    /function FounderSignalGallerySection\(\)/,
    "missing Phase 15 section renderer",
  );
  const renderSlice = sliceBetween(
    page,
    "function FounderSignalGallerySection()",
    "function TrustCustodyLayerSection()",
  );
  match(
    renderSlice,
    /data-phase15-founder-signal-gallery/,
    "missing section hook",
  );
  match(renderSlice, /data-founder-signal-stage/, "missing stage hook");
  match(
    renderSlice,
    /data-founder-signal-tile=\{signal\.id\}/,
    "missing tile hook",
  );
  match(renderSlice, /data-founder-signal-orbit/, "missing orbit hook");
  match(renderSlice, /data-founder-signal-terminal/, "missing terminal hook");
  match(
    renderSlice,
    /FOUNDER_SIGNAL_GALLERY\.map/,
    "section must render deterministic tiles",
  );
  match(
    renderSlice,
    /public-safe/i,
    "section should label the gallery as public-safe",
  );
  match(
    renderSlice,
    /no private contacts/i,
    "section should explicitly avoid private contacts",
  );
  doesNotMatch(
    renderSlice,
    /fetch\(|twitter-api-v2|xurl|postTweet|sendTweet|createWalletClient|signMessage|writeContract|paymentMiddleware|x402Client|Date\.now|Math\.random|canvas|webgl|three/i,
    "Phase 15 render slice must stay static and side-effect free",
  );

  const routeSlice = sliceBetween(
    page,
    "<TrustCustodyLayerSection />",
    "{/* ── LATEST SIGNAL CARD ── */}",
  );
  match(
    routeSlice,
    /<FounderSignalGallerySection \/>/,
    "Phase 15 must sit after TrustCustodyLayerSection",
  );

  match(css, /\.founder-signal-gallery\s*\{/, "missing section CSS");
  for (const cls of ["stage", "orbit", "tiles", "tile", "terminal", "crest"]) {
    match(
      css,
      new RegExp(`\\.founder-signal-gallery__${cls}`),
      `missing ${cls} CSS`,
    );
  }
  match(
    css,
    /@media \(max-width: 820px\)[\s\S]*founder-signal-gallery/,
    "missing mobile CSS",
  );
  match(
    css,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*founder-signal-gallery/,
    "missing reduced-motion CSS",
  );
  match(
    css,
    /@media \(hover: hover\) and \(pointer: fine\)[\s\S]*founder-signal-gallery/,
    "hover polish must be fine-pointer gated",
  );

  for (const admin of admins) {
    doesNotMatch(
      admin,
      /FounderSignalGallerySection|data-phase15-founder-signal-gallery|founder-signal-gallery/,
      "admin route must not import/render Phase 15",
    );
  }

  equal(
    pkg.scripts["test:phase15-founder-signal-gallery"],
    "npx tsx scripts/test-phase15-founder-signal-gallery-contract.ts",
    "missing package script",
  );

  console.log("Phase 15 founder signal gallery contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

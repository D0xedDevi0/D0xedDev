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
    /const AGENT_REPUTATION_GRID = \[/,
    "missing deterministic agent reputation data",
  );
  const dataSlice = sliceBetween(
    page,
    "const AGENT_REPUTATION_GRID = [",
    "const FOUNDER_SIGNAL_GALLERY = [",
  );
  const ids = [...dataSlice.matchAll(/id: "([^"]+)"/g)].map(
    (match) => match[1],
  );
  equal(ids.length, 6, "Phase 16 should render six agent reputation nodes");
  equal(
    ids.join("|"),
    "aura|receipts|reply-guard|x402-rail|community|operator",
    "unexpected agent reputation order",
  );
  for (const token of [
    "aura.helixa.visible",
    "proof.receipts.indexed",
    "reply.guard.armed",
    "x402.reputation.path",
    "community.signal.clean",
    "operator.review.boundary",
  ]) {
    match(
      dataSlice,
      new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      `missing reputation signal ${token}`,
    );
  }
  doesNotMatch(
    dataSlice,
    /private key|secret|admin contact|telegram:\s*"@|discord|phone|email|wallet:\s*"0x/i,
    "public agent reputation data must avoid private contact and custody details",
  );

  match(
    page,
    /function AgentReputationGridSection\(\)/,
    "missing Phase 16 section renderer",
  );
  const renderSlice = sliceBetween(
    page,
    "function AgentReputationGridSection()",
    "function FounderSignalGallerySection()",
  );
  match(renderSlice, /data-phase16-agent-reputation-grid/, "missing section hook");
  match(renderSlice, /data-agent-reputation-stage/, "missing stage hook");
  match(
    renderSlice,
    /data-agent-reputation-node=\{node\.id\}/,
    "missing node hook",
  );
  match(renderSlice, /data-agent-reputation-orbit/, "missing orbit hook");
  match(renderSlice, /data-agent-reputation-terminal/, "missing terminal hook");
  match(renderSlice, /AGENT_REPUTATION_GRID\.map/, "section must render deterministic nodes");
  match(renderSlice, /public-safe/i, "section should label reputation as public-safe");
  match(renderSlice, /review-first/i, "section should preserve review-first posture");
  match(renderSlice, /no private runtime data/i, "section should explicitly avoid private runtime data");
  doesNotMatch(
    renderSlice,
    /fetch\(|twitter-api-v2|xurl|postTweet|sendTweet|createWalletClient|signMessage|writeContract|paymentMiddleware|x402Client|Date\.now|Math\.random|canvas|webgl|three/i,
    "Phase 16 render slice must stay static and side-effect free",
  );

  const routeSlice = sliceBetween(
    page,
    "<FounderSignalGallerySection />",
    "{/* ── LATEST SIGNAL CARD ── */}",
  );
  match(
    routeSlice,
    /<AgentReputationGridSection \/>/,
    "Phase 16 must sit after FounderSignalGallerySection",
  );

  match(css, /\.agent-reputation-grid\s*\{/, "missing section CSS");
  for (const cls of ["stage", "orbit", "nodes", "node", "terminal", "score"]) {
    match(
      css,
      new RegExp(`\\.agent-reputation-grid__${cls}`),
      `missing ${cls} CSS`,
    );
  }
  match(
    css,
    /@media \(max-width: 820px\)[\s\S]*agent-reputation-grid/,
    "missing mobile CSS",
  );
  match(
    css,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*agent-reputation-grid/,
    "missing reduced-motion CSS",
  );
  match(
    css,
    /@media \(hover: hover\) and \(pointer: fine\)[\s\S]*agent-reputation-grid/,
    "hover polish must be fine-pointer gated",
  );

  for (const admin of admins) {
    doesNotMatch(
      admin,
      /AgentReputationGridSection|data-phase16-agent-reputation-grid|agent-reputation-grid/,
      "admin route must not import/render Phase 16",
    );
  }

  equal(
    pkg.scripts["test:phase16-agent-reputation-grid-contract"],
    "npx tsx scripts/test-phase16-agent-reputation-grid-contract.ts",
    "missing package script",
  );

  console.log("Phase 16 agent reputation grid contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

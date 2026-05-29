import { readFile } from "node:fs/promises";
import { ok, match, doesNotMatch, strictEqual } from "node:assert/strict";

const files = {
  page: "app/page.tsx",
  css: "app/globals.css",
  packageJson: "package.json",
  admin: "app/admin/page.tsx",
  adminSocial: "app/admin/social/page.tsx",
};

async function read(path: string) {
  return readFile(path, "utf8");
}

function assertAgentCollabData(page: string) {
  match(
    page,
    /const\s+AGENT_COLLAB_ORBIT_NODES\s*=\s*\[/,
    "Phase 8 should define deterministic agent collaboration orbit nodes",
  );
  match(
    page,
    /const\s+AGENT_COLLAB_HANDOFFS\s*=\s*\[/,
    "Phase 8 should define deterministic collaboration handoff data",
  );

  for (const token of [
    "Cody / Based NUKEM",
    "DEVIO Core",
    "Reviewer Bots",
    "Builder Agents",
    "x402 Endpoints",
    "Receipt Archive",
    "review-first",
    "sideEffects=false",
  ]) {
    ok(
      page.includes(token),
      `agent collaboration orbit should include ${token}`,
    );
  }

  for (const token of [
    "human-to-devio",
    "devio-to-reviewers",
    "reviewers-to-builders",
    "builders-to-x402",
    "x402-to-receipts",
    "receipts-to-human",
  ]) {
    ok(page.includes(token), `agent handoffs should include ${token}`);
  }
}

function assertAgentCollabSection(page: string) {
  match(
    page,
    /function\s+AgentCollabOrbitSection\s*\(/,
    "Phase 8 should render a dedicated AgentCollabOrbitSection",
  );
  match(
    page,
    /eyebrow="phase 8 \/ agent collaboration orbit"/,
    "Phase 8 section should be labeled",
  );
  match(
    page,
    /data-phase8-agent-collab-orbit/,
    "Phase 8 section needs a stable browser hook",
  );
  match(
    page,
    /data-agent-collab-stage/,
    "Agent collaboration orbit stage needs a stable browser hook",
  );
  match(
    page,
    /data-agent-collab-node/,
    "Agent collaboration orbit nodes need stable browser hooks",
  );
  match(
    page,
    /data-agent-collab-handoff/,
    "Agent collaboration handoffs need stable browser hooks",
  );
  match(
    page,
    /data-agent-collab-terminal/,
    "Agent collaboration terminal needs a stable browser hook",
  );
  match(
    page,
    /AGENT_COLLAB_ORBIT_NODES\.map/,
    "Agent collaboration nodes should render from deterministic data",
  );
  match(
    page,
    /AGENT_COLLAB_HANDOFFS\.map/,
    "Agent collaboration handoffs should render from deterministic data",
  );
  match(
    page,
    /<DevioPremiumInteractionSection\s*\/>[\s\S]*<AgentCollabOrbitSection\s*\/>[\s\S]*latest signal/i,
    "Agent collaboration orbit should bridge premium interactions into the latest signal/proof card",
  );
}

function assertAgentCollabCss(css: string) {
  for (const selector of [
    ".agent-collab-orbit",
    ".agent-collab-orbit__stage",
    ".agent-collab-orbit__ring",
    ".agent-collab-orbit__node",
    ".agent-collab-orbit__handoff",
    ".agent-collab-orbit__terminal",
    ".agent-collab-orbit__protocol-grid",
  ]) {
    ok(css.includes(selector), `globals.css should style ${selector}`);
  }

  match(
    css,
    /@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)[\s\S]*\.agent-collab-orbit__node:hover/,
    "Phase 8 hover polish should be gated to fine pointers",
  );
  match(
    css,
    /@media\s*\(max-width:\s*767px\)[\s\S]*\.agent-collab-orbit__stage[\s\S]*max-height:\s*none[\s\S]*overflow:\s*visible/,
    "Phase 8 mobile stage should expand instead of clipping orbit content",
  );
  match(
    css,
    /@media\s*\(max-width:\s*767px\)[\s\S]*\.agent-collab-orbit__grid[\s\S]*display:\s*none/,
    "Phase 8 mobile layout should hide decorative grid layers to reduce dead space",
  );
  match(
    css,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.agent-collab-orbit/,
    "Phase 8 animation/depth layers should be covered by reduced-motion rules",
  );
}

function assertNoAdminLeakOrSideEffects(
  page: string,
  admin: string,
  adminSocial: string,
) {
  for (const adminSource of [admin, adminSocial]) {
    doesNotMatch(
      adminSource,
      /AgentCollabOrbitSection|data-phase8-agent-collab-orbit|agent-collab-orbit/,
      "Phase 8 cinematic agent collaboration orbit must not mount on admin routes",
    );
  }

  const phase8Source = page.slice(
    page.indexOf("function AgentCollabOrbitSection"),
    page.indexOf("function HomepageScrollStory"),
  );
  doesNotMatch(
    phase8Source,
    /Math\.random\(|Date\.now\(|canvas|getContext\(|webgl|three\.js|THREE\./i,
    "Phase 8 should stay deterministic and native CSS/DOM, not random/WebGL",
  );
  doesNotMatch(
    phase8Source,
    /postTweet|twitterClient|xurl|SOCIAL_LIVE_POSTING_APPROVED|fetch\(/,
    "Phase 8 must be visual/read-only and never trigger posting or network actions",
  );
  doesNotMatch(
    phase8Source,
    /fake|placeholder|lorem ipsum/i,
    "Phase 8 copy should avoid placeholder/fake claims",
  );
}

async function main() {
  const [page, css, pkgRaw, admin, adminSocial] = await Promise.all([
    read(files.page),
    read(files.css),
    read(files.packageJson),
    read(files.admin),
    read(files.adminSocial),
  ]);
  const pkg = JSON.parse(pkgRaw);

  assertAgentCollabData(page);
  assertAgentCollabSection(page);
  assertAgentCollabCss(css);
  assertNoAdminLeakOrSideEffects(page, admin, adminSocial);
  strictEqual(
    pkg.scripts?.["test:phase8-agent-collab-orbit"],
    "npx tsx scripts/test-phase8-agent-collab-orbit-contract.ts",
    "package.json should expose npm run test:phase8-agent-collab-orbit",
  );

  console.log("Phase 8 agent collaboration orbit contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

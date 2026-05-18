/**
 * Vercel Build Boundary Guardrail
 * --------------------------------
 *
 * This regression test prevents Next.js app code (`app/**`) from statically
 * or dynamically importing modules that live under paths the Vercel deploy
 * excludes via `.vercelignore`.
 *
 * Background:
 *   `.vercelignore` excludes folders like `skills/` and `.openclaw/` from the
 *   Vercel deployment. Any build-time `import` in `app/**` that resolves into
 *   one of those folders will fail on Vercel (module not found) even though
 *   `npm run build` succeeds locally, because the source file simply is not
 *   uploaded to the Vercel build container.
 *
 * What this script does:
 *   1. Reads `.vercelignore` and collects top-level directory names that are
 *      ignored AND are plausible TS/JS source roots (filtering out env files,
 *      build artifacts, etc.). A small extra allow-list (e.g. `.openclaw/`)
 *      guarantees coverage even if `.vercelignore` is edited.
 *   2. Recursively walks `app/` looking at `.ts`, `.tsx`, `.js`, `.jsx` files.
 *   3. For each file, extracts every static `import ... from "X"` /
 *      `export ... from "X"` / `require("X")` / dynamic `import("X")`
 *      specifier and checks whether it points at an ignored top-level path,
 *      including:
 *        - bare/alias forms:  `@/skills/foo`, `skills/foo`
 *        - relative forms:    `../../../skills/foo`, `../../.openclaw/bar`
 *        - any specifier containing `/skills/` or `/.openclaw/`
 *   4. Reports every violation with file path, line number and the offending
 *      import string, then exits non-zero.
 *
 * Self-test:
 *   The script also runs a tiny inline positive/negative test so we know the
 *   matcher itself is wired up correctly. No external test framework is used.
 *
 * Usage:
 *   npm run test:vercel-boundaries
 */

import { readFileSync, readdirSync, statSync } from "fs";
import { join, relative, resolve } from "path";

const REPO_ROOT = resolve(__dirname, "..");
const APP_DIR = resolve(REPO_ROOT, "app");
const VERCELIGNORE_PATH = resolve(REPO_ROOT, ".vercelignore");

const SCAN_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx"]);

/**
 * Extra ignored roots that must always be checked regardless of `.vercelignore`
 * contents. These are folders that are known never to be uploaded to Vercel
 * and would silently break the deploy if imported from `app/**`.
 */
const ALWAYS_IGNORED_ROOTS = [".openclaw", "skills"];

/**
 * Entries from `.vercelignore` that we should NOT treat as "source dirs"
 * (env files, build outputs, top-level config, etc.). These would either
 * never be imported or are already covered by other tooling.
 */
const NON_SOURCE_IGNORES = new Set([
  ".env",
  ".env.*",
  "CDP_API_KEY.json",
  "artifacts",
  "cache",
  ".prisma",
  ".pi",
  "downloads",
  "nginx",
]);

interface Violation {
  file: string;
  line: number;
  specifier: string;
  reason: string;
}

function readVercelIgnoreRoots(): string[] {
  const raw = readFileSync(VERCELIGNORE_PATH, "utf-8");
  const roots: string[] = [];
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    // Strip leading "./" and a trailing "/" so we end up with the top-level
    // directory or file name only.
    const cleaned = line.replace(/^\.\//, "").replace(/\/$/, "");
    if (!cleaned || cleaned.includes("*")) continue;
    if (cleaned.includes("/")) continue; // nested ignore — out of scope
    if (NON_SOURCE_IGNORES.has(cleaned)) continue;
    roots.push(cleaned);
  }
  return roots;
}

function collectIgnoredRoots(): string[] {
  const fromIgnore = readVercelIgnoreRoots();
  const merged = new Set<string>([...fromIgnore, ...ALWAYS_IGNORED_ROOTS]);
  return Array.from(merged).sort();
}

function walk(dir: string, out: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    if (name === "node_modules" || name.startsWith(".next")) continue;
    const full = join(dir, name);
    let stats;
    try {
      stats = statSync(full);
    } catch {
      continue;
    }
    if (stats.isDirectory()) {
      walk(full, out);
    } else {
      const dot = name.lastIndexOf(".");
      if (dot < 0) continue;
      const ext = name.slice(dot);
      if (SCAN_EXTENSIONS.has(ext)) out.push(full);
    }
  }
  return out;
}

/**
 * Regex set for import specifier extraction. Each pattern's capture group #1
 * is the import specifier string.
 *
 * We deliberately tolerate whitespace and both quote styles. We do NOT try to
 * be a full JS/TS parser — a syntactic regex pass is sufficient for the
 * narrow guardrail we want here, and avoids adding a parser dependency.
 */
const IMPORT_PATTERNS: RegExp[] = [
  // import ... from "X"
  /\bimport\s+(?:[^'"`;]+?\s+from\s+)?["']([^"']+)["']/g,
  // export ... from "X"
  /\bexport\s+(?:\*|\{[^}]*\})\s+from\s+["']([^"']+)["']/g,
  // dynamic import("X")
  /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
  // require("X")
  /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
];

function lineOfIndex(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i++) {
    if (source.charCodeAt(i) === 10 /* \n */) line += 1;
  }
  return line;
}

/**
 * Decide whether a given import specifier resolves into one of the ignored
 * top-level roots. We do a textual check that catches:
 *   - alias forms:    `@/skills/...`
 *   - bare forms:     `skills/...`
 *   - relative forms: `../../../skills/...`, `../../.openclaw/...`
 *   - any specifier whose normalized form contains `/<root>/`
 *
 * We intentionally do NOT resolve to absolute paths because that would miss
 * specifiers that escape the source root via additional `..` segments and is
 * unnecessary for the guardrail: any `/skills/` segment in an `app/**` import
 * specifier is a Vercel hazard, full stop.
 */
function specifierHitsIgnoredRoot(
  specifier: string,
  ignoredRoots: string[],
): string | null {
  // Normalize alias prefix "@/foo" → "/foo" so the same `/root/` check fires.
  const normalized = specifier.startsWith("@/")
    ? "/" + specifier.slice(2)
    : specifier;

  for (const root of ignoredRoots) {
    // Match `<root>/` at the start (bare) or `/<root>/` anywhere (relative or
    // alias form). Escape dots in roots like `.openclaw`.
    const escaped = root.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(^|/)${escaped}/`);
    if (re.test(normalized)) return root;
  }
  return null;
}

function scanFile(file: string, ignoredRoots: string[]): Violation[] {
  let source: string;
  try {
    source = readFileSync(file, "utf-8");
  } catch {
    return [];
  }

  const violations: Violation[] = [];
  for (const pattern of IMPORT_PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(source)) !== null) {
      const specifier = match[1];
      const hit = specifierHitsIgnoredRoot(specifier, ignoredRoots);
      if (hit) {
        violations.push({
          file: relative(REPO_ROOT, file),
          line: lineOfIndex(source, match.index),
          specifier,
          reason: `imports from \`${hit}/\` which is excluded by .vercelignore`,
        });
      }
    }
  }
  return violations;
}

function runSelfTest(ignoredRoots: string[]): void {
  // Positive: safe imports must NOT be flagged.
  const safeSpecifiers = [
    "./metrics-model",
    "../shared/util",
    "next/server",
    "ethers",
    "@/lib/agent-registry",
    "fs/promises",
  ];
  for (const spec of safeSpecifiers) {
    const hit = specifierHitsIgnoredRoot(spec, ignoredRoots);
    if (hit !== null) {
      throw new Error(
        `Self-test failed: safe import \`${spec}\` was incorrectly flagged as hitting \`${hit}/\`.`,
      );
    }
  }

  // Negative: known-bad imports MUST be flagged.
  const badSpecifiers = [
    "../../../../../skills/social-engine/scripts/social-learning",
    "@/skills/social-engine/scripts/visual-engine-plan",
    "skills/social-engine/scripts/fal-visual-media-client",
    "../../../.openclaw/some-tool",
    "@/.openclaw/foo",
  ];
  for (const spec of badSpecifiers) {
    const hit = specifierHitsIgnoredRoot(spec, ignoredRoots);
    if (hit === null) {
      throw new Error(
        `Self-test failed: bad import \`${spec}\` was NOT detected as a boundary violation.`,
      );
    }
  }
}

function main(): void {
  const ignoredRoots = collectIgnoredRoots();
  console.log(
    `[vercel-boundaries] ignored roots: ${ignoredRoots.map((r) => `${r}/`).join(", ")}`,
  );

  runSelfTest(ignoredRoots);
  console.log("[vercel-boundaries] self-test passed");

  const files = walk(APP_DIR);
  console.log(`[vercel-boundaries] scanning ${files.length} files under app/`);

  const violations: Violation[] = [];
  for (const file of files) {
    violations.push(...scanFile(file, ignoredRoots));
  }

  if (violations.length === 0) {
    console.log("[vercel-boundaries] OK — no app/** imports cross a Vercel-ignored boundary.");
    return;
  }

  console.error(
    `\n[vercel-boundaries] FAIL — ${violations.length} forbidden import${violations.length === 1 ? "" : "s"} detected:\n`,
  );
  for (const v of violations) {
    console.error(`  - ${v.file}:${v.line}`);
    console.error(`      specifier: ${v.specifier}`);
    console.error(`      reason:    ${v.reason}`);
  }
  console.error(
    `\nThese paths are excluded by .vercelignore and will break the Vercel build.\n` +
      `Move the imported logic into a co-located module under app/** (or another\n` +
      `path that IS uploaded to Vercel) and re-run \`npm run test:vercel-boundaries\`.\n`,
  );
  process.exit(1);
}

main();

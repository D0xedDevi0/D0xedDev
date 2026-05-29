import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";

const TRUST_ANCHOR = "0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e";

function gitLsFiles(args: string[] = []) {
  return execFileSync("git", ["ls-files", ...args], { encoding: "utf8" })
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function assertNotIncludes(source: string, pattern: RegExp, label: string) {
  assert.doesNotMatch(source, pattern, `${label} must not contain ${pattern}`);
}

async function main() {
  const trackedWorkspace = gitLsFiles([".openclaw/**", "home/**"]);
  assert.deepEqual(
    trackedWorkspace,
    [],
    ".openclaw/** and home/** must not be tracked",
  );

  const gitignore = await readFile(".gitignore", "utf8");
  assert.match(
    gitignore,
    /^\.openclaw\/$/m,
    ".gitignore must block .openclaw/",
  );
  assert.match(gitignore, /^home\/$/m, ".gitignore must block home/");

  const adminAuth = await readFile("app/api/admin/auth.ts", "utf8");
  assert.match(
    adminAuth,
    /export function parseAdminWallets/,
    "shared parser must be exported",
  );
  assert.match(
    adminAuth,
    /No trusted admin wallet configured/i,
    "missing fail-closed configuration error",
  );
  assertNotIncludes(
    adminAuth,
    new RegExp(TRUST_ANCHOR, "i"),
    "shared admin auth",
  );

  const routeFiles = gitLsFiles([
    "app/api/admin/**/route.ts",
    "devio-x402-server/routes/trading.js",
    "scripts/deploy-compose.sh",
  ]);
  for (const path of routeFiles) {
    const source = await readFile(path, "utf8");
    assertNotIncludes(source, new RegExp(TRUST_ANCHOR, "i"), path);
  }

  const nextAdminRoutes = routeFiles.filter((path) =>
    path.startsWith("app/api/admin/social/"),
  );
  for (const path of nextAdminRoutes) {
    const source = await readFile(path, "utf8");
    assert.match(
      source,
      /verifyAdminRequest|adminAuthErrorResponse/,
      `${path} must use shared admin auth`,
    );
    assertNotIncludes(source, /const ADMIN_WALLETS = \(\(\) =>/i, path);
    assertNotIncludes(source, /function normalizeAdminWallet/i, path);
  }

  const adminPage = await readFile("app/admin/page.tsx", "utf8");
  assertNotIncludes(adminPage, new RegExp(TRUST_ANCHOR, "i"), "admin page");
  assert.match(
    adminPage,
    /NEXT_PUBLIC_TRUSTED_ADMIN_WALLETS \|\|\s*process\.env\.NEXT_PUBLIC_TRUSTED_ADMIN_WALLET \|\|\s*""/s,
    "admin page must fail closed when no public admin wallet env is set",
  );
  assert.match(
    adminPage,
    /No admin wallet configured/i,
    "admin page should disclose missing config safely",
  );

  const envExample = await readFile(".env.example", "utf8");
  assertNotIncludes(envExample, new RegExp(TRUST_ANCHOR, "i"), ".env.example");
  assert.match(
    envExample,
    /TRUSTED_ADMIN_WALLET=0xCHANGE_ME_ADMIN_WALLET/i,
    ".env.example should use placeholders, not real wallets",
  );

  assert.ok(
    existsSync("app/api/admin/auth.ts"),
    "shared auth module should exist",
  );
  console.log("security repo hygiene/admin auth contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { NEW_DEVIO_ADDRESS } from "../app/lib/devio-registry";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath: string) =>
  readFileSync(join(repoRoot, relativePath), "utf8");

const footer = read("app/components/Footer.tsx");

// Canonical identity: public surfaces must NOT resolve the DEVIO address from an
// unchecked build-time env override. The registry is the single source of truth.
assert.doesNotMatch(
  footer,
  /NEXT_PUBLIC_DEVIO_TOKEN_ADDRESS/,
  "Footer must not read the unchecked NEXT_PUBLIC_DEVIO_TOKEN_ADDRESS override",
);
assert.doesNotMatch(
  footer,
  /getActiveDevioAddress\s*\(/,
  "Footer must not resolve identity through the env-overridable getActiveDevioAddress helper",
);

// The registry's active Base address is the only acceptable display/copy identity.
assert.equal(
  NEW_DEVIO_ADDRESS,
  "0x112fD9bB2f09777CfcaDeFeD92B3935568F20BA3",
  "registry NEW_DEVIO_ADDRESS should remain the canonical Base v3 identity",
);

assert.match(
  footer,
  /NEW_DEVIO_ADDRESS/,
  "Footer must import the canonical registry identity",
);
// The displayed/copied identity must be a direct binding to the registry
// constant, not a literal re-declaration of the address (which could drift)
// and not an env-resolved value.
assert.match(
  footer,
  /const\s+DEVIO_CONTRACT\s*=\s*NEW_DEVIO_ADDRESS\s*;/,
  "Footer must bind DEVIO_CONTRACT directly to NEW_DEVIO_ADDRESS (no env override)",
);
assert.match(
  footer,
  /\{DEVIO_CONTRACT\}/,
  "Footer must render DEVIO_CONTRACT as the displayed contract address",
);
assert.match(
  footer,
  /navigator\.clipboard\.writeText\(DEVIO_CONTRACT\)/,
  "Footer must copy DEVIO_CONTRACT (the canonical registry identity) to clipboard",
);

console.log("public token identity contract checks passed");

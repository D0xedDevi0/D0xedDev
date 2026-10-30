import { strict as assert } from "node:assert";
import { readFileSync, existsSync } from "node:fs";

const source = readFileSync("app/layout.tsx", "utf8");
assert.match(
  source,
  /metadataBase:\s*new URL\(["']https:\/\/www\.d0xeddev\.com["']\)/,
  "root metadata must resolve relative social images on the canonical HTTPS host",
);
assert.ok(existsSync("public/og-d0xeddev.png"), "default social image must exist in the public directory");
console.log("social metadata canonical base contract passed");

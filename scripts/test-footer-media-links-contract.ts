import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { ok, match } from "node:assert/strict";

const footerPath = "app/components/Footer.tsx";
const homepagePath = "app/page.tsx";
const packagePath = "package.json";

function assertExists(path: string) {
  ok(existsSync(path), `${path} should exist`);
}

async function read(path: string) {
  assertExists(path);
  return readFile(path, "utf8");
}

async function assertFooterMediaLinks() {
  const footer = await read(footerPath);
  const homepage = await read(homepagePath);
  const surfaces = `${footer}\n${homepage}`;

  for (const { label, href } of [
    {
      label: "TikTok",
      href: "https://www.tiktok.com/@d0xeddev?_r=1&_t=ZT-96juhZcpiPe",
    },
    { label: "Suno", href: "https://suno.com/@d0xeddev" },
    {
      label: "YouTube",
      href: "https://youtube.com/@d0xeddev?si=1X22UVTDIwgPaq7w",
    },
  ]) {
    match(surfaces, new RegExp(label), `footer should include ${label}`);
    match(
      surfaces,
      new RegExp(href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      `footer should link to ${href}`,
    );
  }

  match(
    surfaces,
    /const\s+FOOTER_MEDIA_LINKS\s*=\s*\[/,
    "footer should separate media/social links from product footer links",
  );
  match(
    surfaces,
    /aria-label="D0xedDev media channels"/,
    "media links should have an accessible grouped label",
  );
  match(
    surfaces,
    /rel="noopener noreferrer"/,
    "external media links should use safe rel attrs",
  );
}

async function assertPackageScript() {
  const packageJson = await read(packagePath);
  const pkg = JSON.parse(packageJson) as { scripts?: Record<string, string> };
  ok(
    pkg.scripts?.["test:footer-media-links"] ===
      "npx tsx scripts/test-footer-media-links-contract.ts",
    "package.json should expose npm run test:footer-media-links",
  );
}

async function main() {
  await assertFooterMediaLinks();
  await assertPackageScript();
  console.log("footer media links contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

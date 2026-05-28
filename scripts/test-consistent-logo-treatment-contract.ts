import { readFile } from "node:fs/promises";
import { match, doesNotMatch } from "node:assert/strict";

const ROUTES_WITH_SHARED_LOGO = [
  "app/page.tsx",
  "app/trading/page.tsx",
  "app/api/page.tsx",
  "app/sponsors/page.tsx",
] as const;

async function main() {
  const component = await readFile(
    "app/components/DevioLogoMark.tsx",
    "utf-8",
  ).catch(() => "");
  const navbar = await readFile("app/components/NavBar.tsx", "utf-8");
  const globals = await readFile("app/globals.css", "utf-8");

  match(
    component,
    /export default function DevioLogoMark/,
    "shared DevioLogoMark component should exist and be the single product logo primitive",
  );
  match(
    component,
    /import Image from "next\/image";[\s\S]*import \{ LOGO_URL \} from "@\/app\/lib\/constants";/,
    "DevioLogoMark should use the canonical LOGO_URL asset",
  );
  match(
    component,
    /alt = "D0xedDev logo"[\s\S]*alt=\{alt\}/,
    "DevioLogoMark should provide consistent accessible logo alt text",
  );
  match(
    component,
    /data-devio-logo-mark/,
    "DevioLogoMark should expose a stable data hook for browser QA",
  );
  match(
    component,
    /variant = "nav"|variant\?: "nav" \| "hero" \| "page" \| "compact"/,
    "DevioLogoMark should support nav/page/hero/compact variants instead of ad-hoc wrappers",
  );
  match(
    component,
    /D0xed\s*<span>\s*Dev/i,
    "DevioLogoMark should preserve the split D0xed Dev title treatment",
  );
  match(
    component,
    /nav:\s*48/,
    "DevioLogoMark nav variant should preserve the larger 48px mark contract",
  );
  match(
    component,
    /label = "D0xed Dev"/,
    "DevioLogoMark should keep the public brand label consistent",
  );
  doesNotMatch(
    component,
    /<video|canvas|webgl|three/i,
    "shared logo treatment should stay lightweight CSS/Image, no heavy rendering stack",
  );

  match(
    navbar,
    /import DevioLogoMark from "\.\/DevioLogoMark"/,
    "NavBar should use the shared DevioLogoMark primitive",
  );
  doesNotMatch(
    navbar,
    /import Image from "next\/image";[\s\S]*LOGO_URL/,
    "NavBar should not keep a duplicate ad-hoc Image+LOGO_URL logo wrapper",
  );

  for (const routePath of ROUTES_WITH_SHARED_LOGO) {
    const route = await readFile(routePath, "utf-8");
    match(
      route,
      /DevioLogoMark/,
      `${routePath} should render the shared DevioLogoMark in its public product surface`,
    );
    if (routePath !== "app/page.tsx") {
      match(
        route,
        /import DevioLogoMark from "@\/app\/components\/DevioLogoMark"/,
        `${routePath} should import the shared DevioLogoMark component`,
      );
    }
  }

  match(
    globals,
    /\.devio-logo-mark\s*{/,
    "global CSS should define shared DevioLogoMark base styling",
  );
  match(
    globals,
    /\.devio-logo-mark--page[\s\S]*\.devio-logo-mark__image-wrap/,
    "global CSS should define page-level logo scale/glow treatment",
  );
  match(
    globals,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*devio-logo-mark/,
    "logo glints/hover effects should quiet under reduced motion",
  );

  console.log("consistent DEVIO logo treatment contract passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

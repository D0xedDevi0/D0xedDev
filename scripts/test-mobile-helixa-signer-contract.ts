/// <reference types="node" />

import fs from "node:fs";
import path from "node:path";

const pagePath = path.join(process.cwd(), "app", "helixa-signer", "page.tsx");
const source = fs.readFileSync(pagePath, "utf8");

function assertIncludes(needle: string, label: string) {
  if (!source.includes(needle)) {
    throw new Error(`Mobile Helixa signer contract failed: missing ${label}`);
  }
}

function assertMatches(pattern: RegExp, label: string) {
  if (!pattern.test(source)) {
    throw new Error(`Mobile Helixa signer contract failed: missing ${label}`);
  }
}

assertIncludes('const HELIXA_ORIGIN = "api.helixa.xyz";', "Helixa origin constant");
assertIncludes('const REQUIRED_ADDRESS = "0x23129c0472172D75bEd1e6dd061301796760Ecd9";', "DEVIO Helixa wallet default");
assertIncludes('Sign-In With Agent:', "SIWA message prefix");
assertIncludes('Address: ${address}', "SIWA address line");
assertIncludes('Timestamp: ${timestamp}', "SIWA timestamp line");
assertIncludes('@walletconnect/ethereum-provider', "WalletConnect provider dynamic import");
assertIncludes('NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID', "WalletConnect public project id env");
assertIncludes('NEXT_PUBLIC_REOWN_PROJECT_ID', "Reown public project id env fallback");
assertIncludes('eip6963:requestProvider', "EIP-6963 mobile wallet discovery");
assertIncludes('window.rabby', "Rabby direct provider detection");
assertIncludes('runtimeWindow.ethereum?.providers', "multi-provider injected wallet fallback");
assertIncludes('wallet_switchEthereumChain', "Base chain switch request");
assertIncludes('wallet_addEthereumChain', "Base chain add fallback");
assertIncludes('personal_sign', "personal_sign signature flow");
assertIncludes('verifyMessage(siwaMessage, signed)', "local signature verification");
assertIncludes('navigator.share', "mobile share sheet fallback");
assertIncludes('navigator.clipboard.writeText', "mobile copy fallback");
assertIncludes('In-app browser detected', "mobile in-app browser warning");
assertIncludes('No private keys', "private-key safety copy");
assertIncludes('No server upload', "local-only safety copy");
assertMatches(/<main className="min-h-screen[^>]+>/, "mobile-first main shell");
assertMatches(/min-h-16[^"`]*rounded-2xl/, "large phone tap targets");
assertMatches(/aria-live="polite"/, "screen-reader live status");

console.log("✅ Mobile Helixa signer contract passed");

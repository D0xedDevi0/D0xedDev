import { strict as assert } from "node:assert";
import { readFileSync, existsSync } from "node:fs";
const path = "app/studio/page.tsx";
assert.ok(existsSync(path), "private Studio route must exist");
const page = readFileSync(path, "utf8");
for (const term of [
  "Make mine", "Bring mine", "Build Story", "stored in this browser", "Not verified",
  "not published", "Export draft", "Delete draft", "LIVING_NETWORK_KEY",
  "parseLivingNetworkDraft", "exportLivingNetworkDraft", "localStorage",
]) assert.ok(page.includes(term), `missing essential Studio contract: ${term}`);
assert.doesNotMatch(page, /fetch\s*\(|\.post\s*\(|signMessage\s*\(|createWalletClient\s*\(|sendBeacon\s*\(|new XMLHttpRequest|new WebSocket|new EventSource|<form/i,
  "private Studio may not call network or sign");
console.log("living network studio: contract assertions passed");

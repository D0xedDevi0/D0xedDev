import { strict as assert } from "node:assert";
import {
  LIVING_NETWORK_KEY,
  parseLivingNetworkDraft,
  exportLivingNetworkDraft,
} from "../app/lib/living-network-draft.ts";

const good = {
  version: 1,
  person: {
    kind: "linked", name: "Artist Helper", mission: "Help artists make work on Base",
    linkLabel: "My existing agent", verification: "unverified",
    permissions: { read: false, draft: true, publish: false, spend: false, deploy: false },
  },
  story: { intent: "Create a launch brief", artifactUrl: "https://example.org/brief", attribution: "unknown", status: "private-draft" },
};

assert.equal(LIVING_NETWORK_KEY, "d0xeddev:living-network:draft:v1");
assert.deepEqual(parseLivingNetworkDraft(good), good);
assert.deepEqual(parseLivingNetworkDraft(JSON.parse(exportLivingNetworkDraft(good))), good);
assert.equal(exportLivingNetworkDraft(good).includes("privateKey"), false);
const poisoned = {
  ...good, privateKey: "root-secret", person: { ...good.person, apiKey: "person-secret" },
  story: { ...good.story, signature: "story-secret" },
};
const sanitized = parseLivingNetworkDraft(poisoned);
assert.ok(sanitized);
const encoded = exportLivingNetworkDraft(sanitized);
for (const secret of ["root-secret", "person-secret", "story-secret"]) assert.equal(encoded.includes(secret), false);
assert.equal(parseLivingNetworkDraft({ ...good, version: 2 }), null);
assert.equal(parseLivingNetworkDraft({ ...good, person: { ...good.person, verification: "verified" } }), null);
assert.equal(parseLivingNetworkDraft({ ...good, person: { ...good.person, permissions: { ...good.person.permissions, publish: true } } }), null);
assert.equal(parseLivingNetworkDraft({ ...good, person: { ...good.person, name: " ".repeat(1000) } }), null);
assert.equal(parseLivingNetworkDraft({ ...good, person: { ...good.person, mission: "" } }), null);
assert.equal(parseLivingNetworkDraft({ ...good, story: { ...good.story, artifactUrl: "javascript:alert(1)" } }), null);
assert.equal(parseLivingNetworkDraft({ ...good, story: { ...good.story, artifactUrl: "http://127.0.0.1/" } }), null);
assert.equal(parseLivingNetworkDraft({ ...good, story: { ...good.story, status: "published" } }), null);
assert.equal(parseLivingNetworkDraft({ ...good, person: { ...good.person, kind: "new", linkLabel: "" }, story: { ...good.story, artifactUrl: "" } })?.person.kind, "new");
assert.equal(parseLivingNetworkDraft({ ...good, story: { ...good.story, intent: "" } }), null);
assert.equal(parseLivingNetworkDraft({ ...good, story: { ...good.story, intent: "  " } }), null);
for (const bad of [
  "http://127.0.0.1/", "http://10.0.0.1/", "http://172.16.1.1/", "http://192.168.1.1/",
  "http://169.254.169.254/", "http://100.64.0.1/", "http://[::1]/", "http://[::]/",
  "http://[fe80::1]/", "http://[fc00::1]/", "http://localhost/", "http://localhost./",
  "http://foo.localhost/", "http://127.0.0.1.nip.io/", "http://foo.nip.io/", "http://0.0.0.0/",
]) assert.equal(parseLivingNetworkDraft({ ...good, story: { ...good.story, artifactUrl: bad } }), null, `rejected: ${bad}`);
assert.equal(parseLivingNetworkDraft({ ...good, story: { ...good.story, artifactUrl: "https://example.org/ok" } })?.story.artifactUrl, "https://example.org/ok");
assert.equal(exportLivingNetworkDraft(poisoned as typeof good).includes("root-secret"), false);
console.log("living network draft: assertions passed");

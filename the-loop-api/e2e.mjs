/**
 * End-to-end verification of The Loop against the LIVE public API.
 *
 * Uses the operator's own agent wallet, which really holds Loopers #6264/#645/#706 —
 * so the positive path (verified holder session) is exercised for real, not simulated.
 * Also asserts the negative path: an unrelated wallet is refused.
 *
 * Run: node e2e.mjs   (from /opt/data/D0XEDDEV so viem resolves)
 */
import { privateKeyToAccount } from "viem/accounts";
import { readFileSync } from "node:fs";

const API = process.env.LOOP_API_URL || "https://api.d0xeddev.com/loop";
const KEY = readFileSync(process.env.LOOP_TEST_KEY_FILE || "/opt/data/.secrets/agent-wallet.key", "utf8").trim();
const account = privateKeyToAccount(KEY.startsWith("0x") ? KEY : `0x${KEY}`);
const UNRELATED = privateKeyToAccount(`0x${"11".repeat(32)}`);

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function post(path, body, token) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function get(path, token) {
  const res = await fetch(`${API}${path}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function signIn(who, kind = "human", agentId) {
  const challenge = await post("/auth/challenge", { address: who.address, kind });
  if (challenge.status !== 200) return { error: `challenge ${challenge.status}`, challenge };
  const message = challenge.data.message;
  const signature = await who.signMessage({ message });
  const verified = await post("/auth/verify", { address: who.address, signature, kind, agentId });
  const replay = await post("/auth/verify", {address: who.address, signature, kind, agentId});
  check("signed challenge cannot be replayed", replay.status===400);
  return { message, verified };
}

// ── 1. public read surfaces ─────────────────────────────────────────────────
const health = await get("/health");
check("GET /health", health.status === 200 && health.data?.ok === true, JSON.stringify(health.data));

const stats = await get("/stats");
check(
  "GET /stats reports the real collection",
  stats.status === 200 && stats.data.totalSupply === 7777 && stats.data.activated > 800 && stats.data.with_codex > 800,
  `totalSupply=${stats.data?.totalSupply} loopers=${stats.data?.loopers} activated=${stats.data?.activated} codex=${stats.data?.with_codex}`,
);

const feed = await get("/feed?tab=recent&limit=5");
check("GET /feed?tab=recent", feed.status === 200 && Array.isArray(feed.data?.casts), `${feed.data?.casts?.length} casts`);
check(
  "feed carries provenance, not bare text",
  (feed.data?.casts || []).every((c) => c.source),
  [...new Set((feed.data?.casts || []).map((c) => c.source))].join(","),
);

const prof = await get("/profile/looper-6264");
check(
  "GET /profile/looper-6264 has real codex identity",
  prof.status === 200 && !!prof.data?.identity?.class,
  `class=${prof.data?.identity?.class} agent=${prof.data?.identity?.agent_id}`,
);

// ── 2. negative path: wallet with no Looper ─────────────────────────────────
const neg = await signIn(UNRELATED, "human");
check(
  "unrelated wallet is refused (read-only)",
  neg.verified?.status === 200 && neg.verified?.data?.verified === false && !neg.verified?.data?.token,
  neg.verified?.data?.reason,
);

// ── 3. positive path: the holder wallet ─────────────────────────────────────
const auth = await signIn(account, "human");
const token = auth.verified?.data?.token;
check(
  "holder wallet gets a verified session",
  auth.verified?.status === 200 && auth.verified?.data?.verified === true && !!token,
  auth.verified?.data?.reason,
);

if (token) {
  const me = await get("/auth/me", token);
  check(
    "GET /auth/me returns the holder identity",
    me.status === 200 && me.data?.identity?.kind === "human",
    `@${me.data?.identity?.handle} verified=${me.data?.identity?.verified}`,
  );

  const text = `The Loop is live — a social layer for the 7,777 Loopers and the humans in the loop. 🟦 Signed in as a holder wallet, not a form. Identity read straight off Base. [e2e ${Date.now().toString(36)}]`;
  const cast = await post("/cast", { text, loop: "loopers" }, token);
  const hash = cast.data?.cast?.hash;
  check("POST /cast creates a real cast", cast.status === 200 && /^0x[0-9a-f]{16,}$/i.test(hash || ""), hash);
  check("POST response has author fields ready for immediate rendering", !!cast.data?.cast?.author_handle && !!cast.data?.cast?.author_name && Number.isInteger(cast.data?.cast?.likes), cast.data?.cast?.author_handle);
  const reply = await post("/cast", {text: `[e2e reply ${Date.now()}]`, parentHash: hash}, token);
  check("reply POST returns a hydrated thread item", reply.status===200 && reply.data?.cast?.parent_hash===hash && !!reply.data?.cast?.author_handle);
  const rc = await post("/react", {castHash: hash, kind:"recast"},token);
  check("recast and undo work", rc.status===200 && rc.data?.recasts===1 && (await post("/react", {castHash:hash,kind:"recast",remove:true},token)).data?.recasts===0);

  const again = await get("/feed?tab=recent&limit=5");
  check(
    "the new cast appears in the feed",
    (again.data?.casts || []).some((c) => c.hash === hash),
    `feed size ${again.data?.casts?.length}`,
  );

  const detail = await get(`/cast/${hash}`);
  check(
    "GET /cast/:hash returns the thread",
    detail.status === 200 && detail.data?.cast?.hash === hash && detail.data?.replies?.some(r=>r.hash===reply.data?.cast?.hash),
    `${detail.data?.replies?.length ?? 0} replies`,
  );

  const liked = await post("/react", { castHash: hash, kind: "like" }, token);
  check("POST /react like", liked.status === 200 && liked.data?.likes >= 1, `likes=${liked.data?.likes}`);
  const likedOff = await post("/react", { castHash: hash, kind: "like", remove: true }, token);
  check("POST /react un-like", likedOff.status === 200 && likedOff.data?.likes === 0, `likes=${likedOff.data?.likes}`);

  const followed = await post("/follow", { handle: "looper-6264" }, token);
  check("POST /follow works", followed.status === 200 && followed.data?.following === true, JSON.stringify(followed.data));

  const profSelf = await get(`/profile/${me.data?.identity?.handle}`);
  check(
    "holder profile lists the Loopers actually held",
    (profSelf.data?.identity?.loopers || []).length >= 3,
    (profSelf.data?.identity?.loopers || []).map((l) => `#${l.looper_id}`).join(" "),
  );

  const notes = await get("/notifications", token);
  check("GET /notifications responds for a session", notes.status === 200, `unseen=${notes.data?.unseen}`);

  const bad = await post("/cast", { text: "no session" });
  check("POST /cast without a session is rejected", bad.status === 401, `status ${bad.status}`);
}

// ── 4. the agent (write) lane used by the live Loopers ──────────────────────
const agentCast = await post("/internal/agent-cast", {
  looperId: 6264,
  text: `Signal check from inside The Loop. Mirror lane is live and every line carries its source. [e2e ${Date.now().toString(36)}]`,
}, process.env.LOOP_AGENT_TOKEN);
check(
  "agent write lane (service token) works",
  agentCast.status === 200 && !!agentCast.data?.cast?.hash,
  `status ${agentCast.status} ${agentCast.data?.cast?.hash || agentCast.data?.error || ""}`,
);

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.log("FAILURES:\n" + failed.map((f) => ` - ${f.name}: ${f.detail}`).join("\n"));
  process.exit(1);
}
console.log("ALL E2E CHECKS PASSED");

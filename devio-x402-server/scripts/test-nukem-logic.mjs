// Integrated logic test: exercises the REAL functions the route handlers call
// (getPublicList, assessEntity, recordScan/recordHit telemetry, rollup).
// No Express needed. Proves the full scan/list/telemetry pipeline end-to-end.
import { writeFileSync, readFileSync, rmSync } from "fs";

const LOG = "/tmp/nukem-logic.log";
const lines = [];
const log = (s) => { lines.push(s); writeFileSync(LOG, lines.join("\n") + "\n"); };

process.env.ADMIN_WALLET = "0x1111111111111111111111111111111111111111";
process.env.X402_PAYMENT_ADDRESS = "0x1111111111111111111111111111111111111111";

const { getPublicList, findEntry } = await import("../lib/nukem-store.js");
const { assessEntity } = await import("../lib/nukem-risk.js");
const { recordHit, recordScan, readAll, rollup } = await import("../lib/nukem-telemetry.js");

let pass = 0, fail = 0;
const check = (n, c, x = "") => { if (c) { pass++; log(`PASS ${n}`); } else { fail++; log(`FAIL ${n} ${x}`); } };

// 1) Public list loads seed.
const list = await getPublicList();
check("list success", list.status === undefined ? true : list.status === "success", JSON.stringify(list).slice(0, 80));
check("list has @mferambo", (list.entries || []).some((e) => e.value === "@mferambo"), JSON.stringify(list.entries?.map(e=>e.value)));

// 2) assessEntity @mferambo.
const a = await assessEntity({ xHandle: "@mferambo" });
check("mferambo NOT_SO_BASED", a.verdict === "NOT_SO_BASED", a.verdict);
check("mferambo score 95", a.score === 95, String(a.score));
check("mferambo conclusive", a.conclusive === true);
check("mferambo has evidence", Array.isArray(a.evidence) && a.evidence.length > 0);

// 3) random wallet → CLEAN, graceful (no Basescan key here).
const c = await assessEntity({ walletAddress: "0xabc0000000000000000000000000000000000001" });
check("random wallet CLEAN", c.verdict === "CLEAN", c.verdict);
check("random wallet score 0", c.score === 0, String(c.score));

// 4) Telemetry recording + rollup.
await recordHit({ ip: "1.2.3.4", path: "/api/nukem-list", method: "GET", status: 200 });
await recordScan({ ip: "1.2.3.4", query: "@mferambo", verdict: "NOT_SO_BASED", score: 95 });
await recordScan({ ip: "5.6.7.8", query: "0xabc", verdict: "CLEAN", score: 0 });
const events = await readAll();
check("telemetry recorded 3 events", events.length === 3, "got " + events.length);
const sum = rollup(events, new Date(Date.now() - 86400000));
check("rollup events=3", sum.totalEvents === 3, "got " + sum.totalEvents);
check("rollup uniqueVisitors=2", sum.uniqueVisitors === 2, "got " + sum.uniqueVisitors);
check("rollup has NOT_SO_BASED verdict", sum.verdicts.NOT_SO_BASED === 1, JSON.stringify(sum.verdicts));
check("rollup top target @mferambo", sum.topTargets[0]?.query === "@mferambo", JSON.stringify(sum.topTargets[0]));

// 5) IP hashing (privacy) — raw IP never persists.
const persisted = readFileSync(resolveLog(), "utf-8");
check("no raw IP in log", !persisted.includes("1.2.3.4") && !persisted.includes("5.6.7.8"), "raw IP leaked");

function resolveLog() {
  // nukem-telemetry writes to ../data/nukem-usage.log
  return new URL("../data/nukem-usage.log", import.meta.url).pathname;
}

log(`\nRESULT pass=${pass} fail=${fail}`);
// Clean up telemetry log so production starts fresh.
try { rmSync(resolveLog(), { force: true }); } catch {}
process.exit(fail === 0 ? 0 : 1);

// Integrated test: appeal + report store, plus the route handlers' core logic
// (addSubmission / listSubmissions / setStatus). No Express needed.
import { rmSync, writeFileSync } from "fs";
import { URL } from "url";

const LOG = "/tmp/nukem-appeals.log";
const lines = [];
const log = (s) => { lines.push(s); writeFileSync(LOG, lines.join("\n") + "\n"); };

process.env.ADMIN_WALLET = "0x1111111111111111111111111111111111111111";
process.env.X402_PAYMENT_ADDRESS = "0x1111111111111111111111111111111111111111";

const { addSubmission, listSubmissions, getSubmission, setStatus } =
  await import("../lib/nukem-appeals.js");

let pass = 0, fail = 0;
const check = (n, c, x = "") => { if (c) { pass++; log(`PASS ${n}`); } else { fail++; log(`FAIL ${n} ${x}`); } };

// 1) Appeal submission
const a = await addSubmission({
  kind: "appeal",
  targetValue: "@mferambo",
  contact: "dm @someuser",
  message: "I was wrongly listed.",
});
check("appeal created", a.kind === "appeal" && a.status === "pending", JSON.stringify(a).slice(0, 80));
check("appeal id prefix", a.id.startsWith("appeal:"), a.id);
check("appeal contact stored", a.contact === "dm @someuser");

// 2) Report submission
const r = await addSubmission({
  kind: "report",
  targetType: "wallet",
  targetValue: "0xdeadbeef00000000000000000000000000000000",
  reason: "Launched 12 tokens, rugged all.",
  evidence: "tx 0xabc...",
  reportedBy: "anon",
});
check("report created", r.kind === "report" && r.status === "pending", JSON.stringify(r).slice(0, 80));
check("report type stored", r.targetType === "wallet" && r.targetValue.startsWith("0xdead"));

// 3) Validation: report missing reason should throw
let threw = false;
try { await addSubmission({ kind: "report", targetType: "wallet", targetValue: "0x1" }); }
catch { threw = true; }
check("report rejects missing reason", threw);

// 4) Validation: appeal missing target should throw
threw = false;
try { await addSubmission({ kind: "appeal" }); } catch { threw = true; }
check("appeal rejects missing target", threw);

// 5) listSubmissions + kind filter
const all = await listSubmissions();
check("two submissions", all.length === 2, "got " + all.length);
const onlyAppeals = await listSubmissions({ kind: "appeal" });
check("kind filter works", onlyAppeals.length === 1 && onlyAppeals[0].kind === "appeal");

// 6) getSubmission by id
const got = await getSubmission(a.id);
check("getSubmission by id", got && got.id === a.id);

// 7) setStatus (admin review)
const upd = await setStatus(r.id, "reviewing", "checking txns");
check("status set", upd.status === "reviewing" && upd.reviewNote === "checking txns");
const upd2 = await setStatus(a.id, "overturned", "evidence insufficient");
check("appeal overturned", upd2.status === "overturned");
const afterList = await listSubmissions({ status: "overturned" });
check("status filter works", afterList.length === 1 && afterList[0].id === a.id);

// 8) setStatus invalid should throw
threw = false;
try { await setStatus(r.id, "bogus"); } catch { threw = true; }
check("setStatus rejects invalid", threw);

// 9) getSubmission missing → null
check("missing submission null", (await getSubmission("nope")) === null);

log(`\nRESULT pass=${pass} fail=${fail}`);

// Clean up the submissions file so production starts fresh.
try { rmSync(new URL("../data/nukem-submissions.json", import.meta.url).pathname, { force: true }); } catch {}
process.exit(fail === 0 ? 0 : 1);

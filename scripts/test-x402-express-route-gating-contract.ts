import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const files = {
  middleware: "devio-x402-server/middleware/x402-payment.js",
  index: "devio-x402-server/index.js",
  utils: "devio-x402-server/lib/utils.js",
};

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const middleware = readFileSync(files.middleware, "utf8");
const index = readFileSync(files.index, "utf8");
const utils = readFileSync(files.utils, "utf8");

const gatedRoutes = [
  "GET /api/hub-data",
  "GET /api/agent-intel",
  "GET /api/trading/positions",
  "GET /api/trading/signals",
  "GET /api/tasks",
  "GET /api/tasks/:id",
  "POST /api/scam-score",
  "GET /api/collaborations",
  "GET /api/contract-registry",
  "GET /api/social/analytics",
  "GET /api/social/generate",
  "GET /api/ml/model-stats",
  "GET /api/agents/directory/premium",
  "POST /api/agents/invoke",
  "GET /api/agents/analytics",
  "GET /api/learn/stats",
];

const freeAgentRoutes = [
  "/api/agents/status",
  "/api/agents/demo/profile",
  "/api/agents/demo/earnings",
  "/api/agents/demo/social",
];

for (const route of gatedRoutes) {
  assert(middleware.includes(`'${route}'`), `${route} missing from x402 payment middleware`);
  const [method, path] = route.split(" ");
  assert(utils.includes(`'${path}'`) && utils.includes(`method: '${method}'`), `${route} missing from ENDPOINT_PRICING`);
}

// The gate is mounted wrapped: app.use(createEscrowMiddleware(x402PaymentMiddleware)).
// Accept either form, but require a real app.use(...) statement rather than the bare import.
const gateMatch = /app\.use\(\s*(?:createEscrowMiddleware\()?x402PaymentMiddleware\b/.exec(index);
const gateIndex = gateMatch ? gateMatch.index : -1;
const agentRoutesIndex = index.indexOf("app.use('/api', agentRoutes)");
const marketplaceRoutesIndex = index.indexOf("app.use('/api', marketplaceRoutes)");
const mlRoutesIndex = index.indexOf("app.use('/api', mlRoutes)");

assert(gateIndex !== -1, "x402 payment middleware is not mounted");
assert(agentRoutesIndex > gateIndex, "agent routes must mount after x402 middleware so /api/agents/analytics is not captured by /api/agents/:id before payment gate");
assert(marketplaceRoutesIndex > gateIndex, "marketplace routes must mount after x402 middleware so premium analytics/invoke routes are gated");
assert(mlRoutesIndex > gateIndex, "ml routes must mount after x402 middleware so /api/ml/model-stats is gated");
assert(marketplaceRoutesIndex < agentRoutesIndex, "marketplace routes must mount before generic agentRoutes so /api/agents/analytics reaches the intended paid handler after payment verification");
assert(!middleware.includes("'GET /api/agents/:id'"), "generic /api/agents/:id must not be x402-gated because it also captures reserved free slugs like /api/agents/status");

const resolutionProbe = execFileSync(
  "node",
  ["--env-file=./.env.example", "--input-type=module", "-"],
  {
    cwd: process.cwd(),
    encoding: "utf8",
    input: String.raw`
import { x402Server } from './devio-x402-server/config.js';
import { x402PaymentMiddleware } from './devio-x402-server/middleware/x402-payment.js';

function makeRes() {
  return {
    statusCode: 200,
    headers: {},
    status(code) { this.statusCode = code; return this; },
    setHeader(key, value) { this.headers[key] = value; },
    json(body) { console.log(JSON.stringify({ statusCode: this.statusCode, body, headers: Object.keys(this.headers).sort() })); },
    send(body) { console.log(JSON.stringify({ statusCode: this.statusCode, body, headers: Object.keys(this.headers).sort() })); },
  };
}

async function probe(path, method = 'GET') {
  let nextCalled = false;
  await x402PaymentMiddleware(
    {
      path,
      method,
      protocol: 'http',
      headers: { host: '127.0.0.1:4020', accept: 'application/json' },
      header(name) { return this.headers[name.toLowerCase()]; },
      query: {},
      body: {},
      originalUrl: path,
    },
    makeRes(),
    () => { nextCalled = true; console.log(JSON.stringify({ statusCode: 200, nextCalled })); },
  );
}

await x402Server.initialize();
await probe('/api/agents/analytics');
await probe('/api/agents/directory/premium');
await probe('/api/ml/model-stats');
for (const path of ${JSON.stringify(freeAgentRoutes)}) await probe(path);
`,
  },
)
  .trim()
  .split("\n")
  .filter((line) => line.startsWith("{"))
  .map((line) => JSON.parse(line));

const paidProbeCount = 3;
assert(resolutionProbe.length === paidProbeCount + freeAgentRoutes.length, `expected ${paidProbeCount + freeAgentRoutes.length} x402 resolution probe results, got ${resolutionProbe.length}`);
for (const result of resolutionProbe.slice(0, paidProbeCount)) {
  assert(result.statusCode === 402, `expected probe status 402, got ${result.statusCode}`);
  assert(result.headers.includes("PAYMENT-REQUIRED"), "x402 probe should include PAYMENT-REQUIRED header");
}
for (const result of resolutionProbe.slice(paidProbeCount)) {
  assert(result.statusCode === 200 && result.nextCalled === true, "reserved/free agent routes should pass through x402 without payment");
}

console.log("✅ x402 Express route-gating contract passed");

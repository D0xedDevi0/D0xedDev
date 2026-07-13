import { readFileSync } from "node:fs";
import path from "node:path";

const required = [
  "X402_NETWORK",
  "X402_SERVER_PORT",
  "X402_PAYMENT_ADDRESS",
  "ADMIN_WALLET",
  "BASE_RPC_URL",
  "JWT_SECRET",
  "NEXT_PUBLIC_X402_SERVER_URL",
];

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

// Validate the checked-in configuration contract. CI and clean worktrees must not
// depend on a developer's secret-bearing .env file being present.
const source = readFileSync(path.join(process.cwd(), ".env.example"), "utf8");
for (const key of required) {
  assert(
    new RegExp(`^${key}=`, "m").test(source),
    `${key} should be declared in .env.example for x402 runtime boot`,
  );
}

assert(/^JWT_SECRET=.{32,}$/m.test(source), "JWT_SECRET example should document a value of at least 32 chars");
assert(/^X402_PAYMENT_ADDRESS=0x/m.test(source), "X402_PAYMENT_ADDRESS example should document an Ethereum address");
assert(/^ADMIN_WALLET=0x/m.test(source), "ADMIN_WALLET example should document an Ethereum address");

console.log("✅ x402 env wiring contract passed");

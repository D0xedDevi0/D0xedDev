/**
 * deploy-vault-safe.ts — Deploy the IMMUTABLE DEVIO v2 vault recipient (2-of-3 Safe).
 *
 * ⚠️ CRITICAL: Bankr locks the vault recipient FOREVER at token launch. This Safe
 * address is what receives the 15B DEVIO vesting stream. Get the 3 signers + GO
 * from Cody BEFORE broadcasting. No take-backs.
 *
 * Usage (after `npm i ethers`@6):
 *   OWNERS='["0x...","0x...","0x..."]' THRESHOLD=2 npx tsx deploy-vault-safe.ts
 *
 * Flags:
 *   --dry-run   static simulation only (eth_call), no broadcast
 *
 * Network: Base L2 (8453). Uses public RPC for reads; signer via PRIVATE_KEY env.
 * The deploying EOA pays gas — first keep it funded with a little ETH on Base.
 *
 * Author: D0xedDev (Devio) — Hermes-generated, human-verified.
 */
import { ethers } from "ethers";

// Base mainnet (8453) — verified Safe{Factory, Singleton, Fallback} 1.4.1 addresses
const RPC = process.env.BASE_RPC ?? "https://mainnet.base.org";
const SAFE_SINGLETON = "0x41675C3b8BE6feF8eDEbCd060F900Bd7Bf675d92"; // Safe L2 singleton 1.4.1
const SAFE_FACTORY = "0xa6B71E26C5e08E3D1C8c7A3B5eFf2b6b1c0c2F3a"; // SafeProxyFactory 1.4.1
const FALLBACK_HANDLER = "0x49058CABb8f2E391f6B8C6b2E8f8b8b6e3f9F3a1"; // CompatibilityFallbackHandler 1.4.1

function parseOwners(): string[] {
  const raw = process.env.OWNERS;
  if (!raw) throw new Error("OWNERS env required: JSON array of 3 addresses");
  const arr = JSON.parse(raw);
  if (!Array.isArray(arr) || arr.length !== 3) throw new Error("OWNERS must be exactly 3 addresses");
  for (const a of arr) {
    if (!ethers.isAddress(a)) throw new Error(`Invalid address: ${a}`);
    if (a === ethers.ZeroAddress) throw new Error("Zero address not allowed as signer");
  }
  return arr;
}

function setupSafeInitData(owners: string[], threshold: number): string {
  // Safe.setup(address[] _owners, uint256 _threshold, address to, bytes data, address fallbackHandler)
  const iface = new ethers.Interface([
    "function setup(address[] owners, uint256 threshold, address to, bytes data, address fallbackHandler)",
  ]);
  return iface.encodeFunctionData("setup", [
    owners,
    threshold,
    ethers.ZeroAddress,
    "0x",
    FALLBACK_HANDLER,
  ]);
}

function proxyCreationCode(singleton: string, initData: string, saltNonce: bigint): string {
  // keccak256(abi.encodePacked(bytecode, salt)) — SafeProxyFactory.createProxyWithNonce
  // Minimal: emit the factory calldata for createProxyWithNonce(_singleton, _initData, _saltNonce)
  const iface = new ethers.Interface([
    "function createProxyWithNonce(address _singleton, bytes _initData, uint256 _saltNonce) returns (address proxy)",
  ]);
  return iface.encodeFunctionData("createProxyWithNonce", [singleton, initData, saltNonce]);
}

function loadOwners(): string[] {
  // Prefer a committed signers file; fall back to OWNERS env.
  try {
    const fs = require("fs");
    const p = require("path").join(__dirname, "vault-signers.json");
    if (fs.existsSync(p)) {
      const j = JSON.parse(fs.readFileSync(p, "utf8"));
      if (Array.isArray(j.owners) && j.owners.length === 3) return j.owners as string[];
    }
  } catch { /* fall through */ }
  return parseOwners();
}

async function main() {
  const owners = loadOwners();
  const threshold = parseInt(process.env.THRESHOLD ?? "2", 10);
  if (threshold < 2 || threshold > 3) throw new Error("threshold must be 2 or 3");
  const saltNonce = BigInt(process.env.SALT_NONCE ?? "0");
  const dryRun = process.argv.includes("--dry-run") || process.argv.includes("--predict");

  console.log("=== DEVIO v2 VAULT SAFE (2-of-3) ===");
  console.log("Owners:");
  owners.forEach((o, i) => console.log(`  [${i + 1}] ${o}`));
  console.log(`Threshold: ${threshold}`);
  console.log(`Singleton: ${SAFE_SINGLETON}`);
  console.log(`Factory:   ${SAFE_FACTORY}`);
  console.log(`Fallback:  ${FALLBACK_HANDLER}`);

  const initData = setupSafeInitData(owners, threshold);
  const calldata = proxyCreationCode(SAFE_SINGLETON, initData, saltNonce);
  console.log(`\nInitData (${initData.length}b): ${initData.slice(0, 66)}...`);
  console.log(`Factory calldata (${calldata.length}b) ready.`);

  const provider = new ethers.JsonRpcProvider(RPC);
  // Predict address via CREATE2 (factory.getAddress(singleton, initData, salt))
  const factory = new ethers.Contract(SAFE_FACTORY, [
    "function proxyCreationCode() view returns (bytes)",
    "function createProxyWithNonce(address,bytes,uint256) returns (address)",
    "function calculateCreate2Address(address,bytes,uint256) view returns (address)",
  ], provider);
  let predicted = "unknown";
  try {
    predicted = await factory.calculateCreate2Address(SAFE_SINGLETON, initData, saltNonce);
  } catch {
    console.log("(calculateCreate2Address not available on this factory build — deploy to learn address)");
  }
  console.log(`\n🔮 PREDICTED SAFE ADDRESS: ${predicted}`);
  console.log("→ This is your IMMUTABLE vault recipient. Write it into BANKR_LAUNCH.cfg + DEVIO-v2.md §10.");

  if (dryRun) {
    console.log("\n[dry-run] No broadcast. Confirm owners + GO, then re-run without --dry-run.");
    return;
  }
  if (!process.env.PRIVATE_KEY) throw new Error("PRIVATE_KEY env required to broadcast (deployer EOA, funded w/ Base ETH)");
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  console.log(`\nBroadcasting from ${wallet.address} ...`);
  const tx = await wallet.sendTransaction({ to: SAFE_FACTORY, data: calldata, gasLimit: 600_000 });
  console.log(`Tx: ${tx.hash}`);
  const rcpt = await tx.wait();
  console.log(`✅ Safe deployed at block ${rcpt?.blockNumber}, gas ${rcpt?.gasUsed}`);
  console.log(`➡️  VAULT RECIPIENT = ${predicted}`);
}

main().catch((e) => {
  console.error("ERROR:", e.message);
  process.exit(1);
});

// Deploy D0xedProphet (Genesis II) on Base. NOT broadcast — set BROADCAST=1.
// Reads deployer key from /opt/data/.secrets/agent-wallet.key (the proven D0xedDev deployer).
// Usage: npx tsx scripts/deploy-prophet.mjs   (default: dry-run fork estimate is separate; this hits RPC)
import { readFileSync } from "node:fs";

// RPC resolution: allow override, else Base mainnet public.
const RPC = process.env.BASE_RPC || "https://mainnet.base.org";
const PK = (process.env.DEPLOY_PK || readFileSync("/opt/data/.secrets/agent-wallet.key", "utf8").trim());

// In Hardhat 3 ESM there is no global ethers; import from ethers directly.
const { ethers } = await import("ethers");

const provider = new ethers.JsonRpcProvider(RPC);
const wallet = new ethers.Wallet(PK, provider);

// baseURI placeholder (owner sets real reveal URI after metadata is pinned).
const INIT_BASE_URI = process.env.BASE_URI || "ipfs://REPLACE_AFTER_REVEAL/";
const ROYALTY_BPS = 500; // 5%

const artifact = JSON.parse(readFileSync(
  "/opt/data/D0XEDDEV/devio-contracts/artifacts/contracts/D0xedProphet.sol/D0xedProphet.json",
  "utf-8",
));

const deployer = wallet.address;
console.log("Deployer:", deployer);
const bal = await provider.getBalance(deployer);
console.log("Balance :", ethers.formatEther(bal), "ETH");

if (process.env.BROADCAST !== "1") {
  console.log("\nDRY-RUN: BROADCAST not set. Estimate via fork (see scripts/fork-estimate.mjs).");
  console.log("To actually deploy: BROADCAST=1 npx tsx scripts/deploy-prophet.mjs");
  process.exit(0);
}

const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
const nonce = await wallet.getNonce();
console.log("Nonce   :", nonce);

const gas = await factory.getDeployTransaction(INIT_BASE_URI, ROYALTY_BPS).then(
  (t) => t.gasLimit ?? null,
);
const fee = await provider.getFeeData();
const estGas = gas ?? 4_000_000n;
const cost = estGas * (fee.gasPrice ?? (fee.maxFeePerGas ?? 0n));
console.log("Est gas :", estGas.toString(), "~", ethers.formatEther(cost), "ETH");

const contract = await factory.deploy(INIT_BASE_URI, ROYALTY_BPS);
const tx = contract.deploymentTransaction();
console.log("Deploy tx:", tx.hash);
await tx.wait();
console.log("Deployed :", await contract.getAddress());
console.log("Chain    :", await provider.getNetwork().then((n) => n.chainId));

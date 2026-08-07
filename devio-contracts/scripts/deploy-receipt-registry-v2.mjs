import { ContractFactory, formatEther, JsonRpcProvider, Wallet } from "ethers";
import { readFileSync } from "node:fs";

const key = readFileSync("/opt/data/.secrets/agent-wallet.key", "utf-8").trim();
const RPC = "https://mainnet.base.org";

async function main() {
  const provider = new JsonRpcProvider(RPC);
  const wallet = new Wallet(key, provider);
  console.log("Deployer:", await wallet.getAddress());

  const balance = await provider.getBalance(wallet.address);
  console.log("Balance:", formatEther(balance), "ETH");

  const artifact = JSON.parse(readFileSync(
    "artifacts/contracts/DevioX402ReceiptRegistry.sol/DevioX402ReceiptRegistry.json",
    "utf-8"
  ));
  const factory = new ContractFactory(artifact.abi, artifact.bytecode, wallet);
  console.log("Deploying...");
  const registry = await factory.deploy();
  const tx = registry.deploymentTransaction();
  if (!tx) throw new Error("no tx");

  console.log("Tx:", tx.hash);
  await tx.wait();
  const addr = await registry.getAddress();
  console.log("Deployed to:", addr);

  const services = ["agent-intel","scam-score","trading-signals","social-generate","agent-directory-premium"];
  for (const svc of services) {
    const rt = await registry.registerService(svc);
    await rt.wait();
    console.log("  registered:", svc);
  }
  console.log("Done. Address:", addr);
}
main().catch((err) => { console.error(err); process.exit(1); });

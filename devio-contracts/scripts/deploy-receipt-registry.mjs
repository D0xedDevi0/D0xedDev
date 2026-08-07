import { ContractFactory, JsonRpcProvider, Wallet } from "ethers";
import { readFileSync } from "node:fs";
import dotenv from "dotenv";
dotenv.config({ path: "../.env" });

async function main() {
  const provider = new JsonRpcProvider(`https://base-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`);
  const wallet = new Wallet(process.env.DEVIO_WALLET_KEY || "", provider);
  console.log("Deployer:", await wallet.getAddress());

  const balance = await provider.getBalance(wallet.address);
  console.log("Balance:", ethers.formatEther(balance), "ETH");

  const artifact = JSON.parse(readFileSync("artifacts/contracts/DevioX402ReceiptRegistry.sol/DevioX402ReceiptRegistry.json", "utf-8"));
  const factory = new ContractFactory(artifact.abi, artifact.bytecode, wallet);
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
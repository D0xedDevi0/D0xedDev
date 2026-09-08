import { ContractFactory, JsonRpcProvider, Wallet } from "ethers";
import { readFileSync } from "node:fs";

const provider = new JsonRpcProvider("https://mainnet.base.org");
const raw = readFileSync("/opt/data/.secrets/agent-wallet.key", "utf8").trim();
const wallet = new Wallet(raw.startsWith("0x") ? raw : "0x" + raw, provider);

const artifact = JSON.parse(readFileSync(
  "artifacts/contracts/MeshExecutor.sol/MeshExecutor.json", "utf8"
));
const factory = new ContractFactory(artifact.abi, artifact.bytecode, wallet);
const contract = await factory.deploy();
console.log("deploy tx:", contract.deploymentTransaction()?.hash);
await contract.deploymentTransaction()?.wait();
console.log("MeshExecutor deployed:", await contract.getAddress());
console.log("owner:", await contract.owner());

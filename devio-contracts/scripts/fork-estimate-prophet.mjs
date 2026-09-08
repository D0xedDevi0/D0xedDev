// Fork-estimate D0xedProphet deploy + free mint on a live Base mainnet fork via anvil.
import { execSync, spawn } from "node:child_process";

const RPC = process.env.BASE_RPC || "https://mainnet.base.org";
const PORT = 8559;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FOUNDRY = "/opt/data/.foundry/bin";
const ENV = { ...process.env, PATH: `${FOUNDRY}:${process.env.PATH}` };

const sh = (cmd) => execSync(cmd, { env: ENV, encoding: "utf-8" }).trim();
const cast = (...a) => sh(`${FOUNDRY}/cast ${a.join(" ")}`);

console.log("Spawning anvil fork of", RPC);
const anvil = spawn(`${FOUNDRY}/anvil`, ["--fork-url", RPC, "--port", String(PORT), "--silent"]);
await sleep(5000);

const PK = sh("cat /opt/data/.secrets/agent-wallet.key | tr -d '\\n'");
const RPC_URL = `http://127.0.0.1:${PORT}`;

try {
  const DEPLOYER = cast("wallet", "address", "--private-key", PK);
  // anvil default account #0 (funded + unlocked)
  const ADMIN = "0xf39F9038B1B88E9F873c5C7e5A2E5f00dE1E6e9F";
  execSync(`${FOUNDRY}/cast send --unlocked --from ${ADMIN} --to ${DEPLOYER} --value 1ether --rpc-url ${RPC_URL}`, { env: ENV });
  console.log("Funded deployer", DEPLOYER, "on fork");

  const art = JSON.parse(sh("cat /opt/data/D0XEDDEV/devio-contracts/artifacts/contracts/D0xedProphet.sol/D0xedProphet.json"));
  const ARGS = cast("abi-encode", "constructor(string,uint96)", "ipfs://QmTEST/", "500").replace(/^0x/, "");
  const full = art.bytecode + ARGS;

  console.log("Deploying via cast send --create ...");
  const dep = JSON.parse(sh(`${FOUNDRY}/cast send --private-key ${PK} --create ${full} --rpc-url ${RPC_URL} --json`));
  const addr = dep.contractAddress;
  console.log("Deployed at:", addr);
  console.log("Deploy gas used:", dep.receipt?.gasUsed ?? "n/a");

  cast("send", "--private-key", PK, "--to", addr, "setMintActive(bool)", "true", "--rpc-url", RPC_URL);
  const mintJson = JSON.parse(sh(`${FOUNDRY}/cast send --private-key ${PK} --to ${addr} "mint(uint256)" 5 --rpc-url ${RPC_URL} --json`));
  console.log("Mint 5 gas used:", mintJson.receipt?.gasUsed ?? "n/a");

  console.log("TotalSupply:", cast("call", addr, "totalSupply()(uint256)", "--rpc-url", RPC_URL));
  console.log("BalanceOf(deployer):", cast("call", addr, "balanceOf(address)(uint256)", DEPLOYER, "--rpc-url", RPC_URL));
  console.log("tokenURI(0):", cast("call", addr, "tokenURI(uint256)(string)", "0", "--rpc-url", RPC_URL));
  console.log("royaltyInfo(0,1e6):", cast("call", addr, "royaltyInfo(uint256,uint256)(address,uint256)", "0", "1000000", "--rpc-url", RPC_URL));
  console.log("\nFORK TEST OK — deploy + free mint verified on live Base fork.");
} finally {
  anvil.kill("SIGKILL");
}

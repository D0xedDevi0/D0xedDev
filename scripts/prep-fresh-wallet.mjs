// PREP: generate a fresh dedicated agent wallet (never touched Helixa) and check funding sources.
// Saves key LOCALLY only. Prints NO secret. Reads balances (read-only). Moves nothing yet.
import fs from "fs";
import { Wallet, JsonRpcProvider, Contract, formatUnits, formatEther } from "ethers";

const RPC = "https://mainnet.base.org";
const provider = new JsonRpcProvider(RPC);
const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const ERC20_ABI = ["function balanceOf(address) view returns (uint256)"];

// 1) Fresh wallet
const fresh = Wallet.createRandom();
const keyFile = "/opt/data/D0XEDDEV/.agent_fresh_wallet.json";
fs.writeFileSync(keyFile, JSON.stringify({ address: fresh.address, privateKey: fresh.privateKey }, null, 2));
fs.chmodSync(keyFile, 0o600);
console.log("FRESH AGENT WALLET (new, never registered):", fresh.address);
console.log("key saved locally (chmod 600):", keyFile);

// 2) Funding source candidates
const trading = "0x23129c0472172D75bEd1e6dd061301796760Ecd9";
const smart   = "0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e";
const usdc = new Contract(USDC, ERC20_ABI, provider);
for (const [label, addr] of [["trading", trading], ["smart", smart], ["fresh", fresh.address]]) {
  const eth = await provider.getBalance(addr);
  const usd = await usdc.balanceOf(addr);
  console.log(`${label.padEnd(8)} ${addr}  ETH=${formatEther(eth)}  USDC=${formatUnits(usd,6)}`);
}

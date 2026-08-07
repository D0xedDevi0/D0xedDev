// STEP A: fund the fresh agent wallet from trading wallet.
// Sends dust ETH (gas buffer) + 1.10 USDC (1.0 fee + buffer) to fresh wallet.
// Trading key loaded from env file (never printed). Uses ethers v6.
import fs from "fs";
import { Wallet, JsonRpcProvider, Contract, parseUnits, parseEther, formatEther, formatUnits } from "ethers";

const RPC = "https://mainnet.base.org";
const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const TRADING = "0x23129c0472172D75bEd1e6dd061301796760Ecd9";
const FRESH = JSON.parse(fs.readFileSync("/opt/data/D0XEDDEV/.agent_fresh_wallet.json","utf8")).address;

const ERC20_ABI = ["function transfer(address,uint256) returns (bool)", "function balanceOf(address) view returns (uint256)"];
const provider = new JsonRpcProvider(RPC);

function loadKey() {
  for (const f of ["/opt/data/.env.d0xeddev_populated", "/opt/data/.env"]) {
    if (!fs.existsSync(f)) continue;
    for (const ln of fs.readFileSync(f,"utf8").split("\n")) {
      const m = ln.match(/^\s*(?:export\s+)?(TRADING_WALLET_PRIVATE_KEY|WALLET_PRIVATE_KEY|AGENT_SIGNING_KEY)\s*=\s*["']?([0-9a-fA-Fx]{64})["']?\s*$/);
      if (m) return m[2];
    }
  }
  return null;
}
const wallet = new Wallet(loadKey(), provider);
if (wallet.address.toLowerCase() !== TRADING.toLowerCase()) {
  console.error("❌ key mismatch"); process.exit(2);
}
console.log("Funding from trading wallet:", wallet.address);

const usdc = new Contract(USDC, ERC20_ABI, wallet);
const sendEth = parseEther("0.0006");
const sendUsdc = parseUnits("1.10", 6);

const tx1 = await wallet.sendTransaction({ to: FRESH, value: sendEth });
console.log("ETH tx:", tx1.hash);
await tx1.wait();
console.log("✅ ETH confirmed");

const tx2 = await usdc.transfer(FRESH, sendUsdc);
console.log("USDC tx:", tx2.hash);
const rc = await tx2.wait();
console.log("✅ USDC confirmed, gas used:", rc.gasUsed?.toString());

const balEth = await provider.getBalance(FRESH);
const balUsdc = await usdc.balanceOf(FRESH);
console.log(`FRESH ${FRESH}  ETH=${formatEther(balEth)}  USDC=${formatUnits(balUsdc,6)}`);

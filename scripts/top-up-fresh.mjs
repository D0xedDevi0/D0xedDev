// TOP-UP: send 1.0 USDC to fresh wallet so the mint has fee coverage.
import fs from "fs";
import { Wallet, JsonRpcProvider, Contract, parseUnits, formatUnits } from "ethers";
const RPC="https://mainnet.base.org";
const USDC="0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const TRADING="0x23129c0472172D75bEd1e6dd061301796760Ecd9";
const FRESH=JSON.parse(fs.readFileSync("/opt/data/D0XEDDEV/.agent_fresh_wallet.json","utf8")).address;
const ERC20=["function transfer(address,uint256) returns (bool)","function balanceOf(address) view returns (uint256)"];
const p=new JsonRpcProvider(RPC);
function loadKey(){for(const f of ["/opt/data/.env.d0xeddev_populated","/opt/data/.env"]){if(!fs.existsSync(f))continue;for(const ln of fs.readFileSync(f,"utf8").split("\n")){const m=ln.match(/^\s*(?:export\s+)?(TRADING_WALLET_PRIVATE_KEY|WALLET_PRIVATE_KEY|AGENT_SIGNING_KEY)\s*=\s*["']?([0-9a-fA-Fx]{64})["']?\s*$/);if(m)return m[2];}}return null;}
const w=new Wallet(loadKey(),p);
if(w.address.toLowerCase()!==TRADING.toLowerCase()){console.error("❌ key mismatch");process.exit(2);}
const usdc=new Contract(USDC,ERC20,w);
const amt=parseUnits("1.0",6);
const tx=await usdc.transfer(FRESH,amt);
console.log("topup tx:",tx.hash);
await tx.wait();
const bal=await usdc.balanceOf(FRESH);
console.log(`✅ fresh wallet USDC now: ${formatUnits(bal,6)}`);

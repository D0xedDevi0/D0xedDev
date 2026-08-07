import fs from "fs";
import { Contract, JsonRpcProvider } from "ethers";
const RPC = "https://mainnet.base.org";
const HELIXA = "0x2e3B541C59D38b84E3Bc54e977200230A204Fe60";
const FROM = "0x23129c0472172D75bEd1e6dd061301796760Ecd9";
const abi = ["function ownerOf(uint256) view returns (address)"];
const c = new Contract(HELIXA, abi, new JsonRpcProvider(RPC));
console.log("=== Trading wallet still holds any Helixa NFT? ===");
for (const id of [1424, 5219, 1073, 1074, 1075]) {
  try { const o = await c.ownerOf(id); console.log(`#${id}: ${o} ${o.toLowerCase()===FROM.toLowerCase()?"<< STILL HERE":""}`); }
  catch(e){ console.log(`#${id}: err ${e.message.slice(0,40)}`); }
}
console.log("\n=== #1073 vs #5219: owner vs controller ===");
for (const id of [1073, 5219]) {
  const j = await (await fetch(`https://api.helixa.xyz/api/v2/agent/${id}`)).json().catch(()=>({}));
  console.log(`#${id}: name=${j.name} framework=${j.framework} owner=${j.owner} agentAddress=${j.agentAddress} operator=${j.operator} soulbound=${j.soulbound} verified=${j.verified}`);
}

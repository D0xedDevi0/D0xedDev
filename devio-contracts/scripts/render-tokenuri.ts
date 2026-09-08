// Render the REAL on-chain AgentPass tokenURI (Genesis token 0 + Common token 1000)
// to SVG files so the art can be confirmed end-to-end (not the python mirror).
// Run: npx hardhat run scripts/render-tokenuri.ts
import { ethers } from "hardhat";
import { deployMockERC20 } from "../test/helpers/setup.js";
import fs from "fs";

async function main() {
  const USDC_6 = 1_000_000n;
  const s = await ethers.getSigners();
  const owner = s[0], buyer = s[1];

  const usdc: any = await deployMockERC20("USDC", "USDC", 6);
  const Pass = await ethers.getContractFactory("AgentPass");
  const pass: any = await Pass.deploy(250, await usdc.getAddress());
  await pass.waitForDeployment();
  await pass.setMintActive(true);
  await usdc.mint(buyer.address, 100_000n * USDC_6);
  await usdc.connect(buyer).approve(await pass.getAddress(), 100_000n * USDC_6);

  // mint tokens 0..1000 in chunks (Genesis 0..999, token 1000 = Common)
  let left = 1001;
  while (left > 0) { const q = Math.min(left, 250); await pass.connect(buyer).mint(q); left -= q; }
  console.log("supply:", (await pass.totalSupply()).toString());

  const outDir = "/opt/data/base-opportunities/art/onchain";
  fs.mkdirSync(outDir, { recursive: true });

  for (const tid of [0, 1000, 999]) {
    const tier = (await pass.tokenTier(tid)).toString();
    const uri = await pass.tokenURI(tid);
    const jsonStr = Buffer.from(uri.slice("data:application/json;base64,".length), "base64").toString();
    const meta = JSON.parse(jsonStr);
    const svg = Buffer.from(meta.image.slice("data:image/svg+xml;base64,".length), "base64").toString();
    const nm = `token${tid}_${tier === "1" ? "genesis" : "common"}`;
    fs.writeFileSync(`${outDir}/${nm}.svg`, svg);
    console.log("wrote", nm, "tier", tier, "name", meta.name, "attrs", JSON.stringify(meta.attributes));
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
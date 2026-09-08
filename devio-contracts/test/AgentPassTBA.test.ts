import { expect } from "chai";
import {
  ethers,
  getSigners,
  deployMockERC20,
} from "./helpers/setup.js";

// Canonical ERC-6551 registry (same address on all EVM chains).
const REGISTRY = "0x000000006551c19487814612e58FE06813775758";
const SALT = ethers.zeroPadBytes(ethers.toUtf8Bytes("pass"), 32); // bytes32
const USDC_6 = 1_000_000n;

// Run ONLY against a Base mainnet fork: anvil --fork-url https://mainnet.base.org
describe("AgentPass TBA (ERC-6551) — Base fork pairing", () => {
  let pass: any;
  let usdc: any;
  let holder: any;
  let implAddr: string;

  before(async function () {
    const registryCode = await ethers.provider.getCode(REGISTRY);
    if (!registryCode || registryCode === "0x" || registryCode === "0x0") {
      console.log("[skip] needs --network base-fork (anvil on :8555)");
      this.skip();
    }
  });

  it("derives a deterministic TBA matching the canonical registry", async function () {
    usdc = await deployMockERC20("USDC", "USDC", 6);
    const Pass = await ethers.getContractFactory("AgentPass");
    pass = await Pass.deploy(250, await usdc.getAddress());
    await pass.waitForDeployment();

    // Deploy the ERC6551Account implementation (the "NFT is a wallet" primitive).
    const Impl = await ethers.getContractFactory("ERC6551Account");
    const impl = await Impl.deploy(); // no-arg proxy singleton
    await impl.waitForDeployment();
    implAddr = await impl.getAddress();

    const s = await getSigners(2);
    holder = s[0];
    await usdc.mint(holder.address, 100n * USDC_6);
    await usdc.connect(holder).approve(await pass.getAddress(), 100n * USDC_6);
    await pass.setMintActive(true);
    await pass.connect(holder).mint(1); // token #0

    // Configure TBA: canonical registry + our impl + deterministic salt.
    await pass.setTBAConfig(REGISTRY, implAddr, SALT);

    // Pre-compute what the CANONICAL registry would derive.
    const registry = await ethers.getContractAt(
      ["function account(address,bytes32,uint256,address,uint256) view returns (address)"],
      REGISTRY
    );
    const expected = await registry.account(implAddr, SALT, 8453, await pass.getAddress(), 0);

    // The hook on AgentPass must return the SAME address — proof of correct wiring.
    const derived = await pass.tokenBoundAccount(0);
    expect(derived.toLowerCase()).to.equal(expected.toLowerCase());
    expect(derived).to.not.equal(ethers.ZeroAddress);
    console.log("TBA for pass #0:", derived);

    // Deploy the account on-demand (create2 — the CANONICAL registry does this).
    const registry2 = await ethers.getContractAt(
      [
        "function createAccount(address,bytes32,uint256,address,uint256) returns (address)",
        "function account(address,bytes32,uint256,address,uint256) view returns (address)",
      ],
      REGISTRY
    );
    const tx = await registry2.createAccount(implAddr, SALT, 8453, await pass.getAddress(), 0);
    await tx.wait();
    const deployed = await registry2.account(implAddr, SALT, 8453, await pass.getAddress(), 0);
    expect(deployed.toLowerCase()).to.equal(derived.toLowerCase());

    // Now owner() of the deployed account resolves to the current NFT holder.
    const acct = await ethers.getContractAt("ERC6551Account", derived);
    const owner = await acct.owner();
    expect(owner.toLowerCase()).to.equal(holder.address.toLowerCase());
    console.log("TBA owner == holder:", owner);
  });
});
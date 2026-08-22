import { expect } from "chai";
import { ethers, expectRevert, keccak256, toUtf8Bytes, ZeroAddress } from "./helpers/setup.js";

/**
 * DAGENT Phase 0.5 — ERC-6551 wiring.
 *
 * Verifies the corrected IERC6551Registry interface computes the SAME token-bound
 * account address as the canonical ERC-6551 v0.3 registry (deployed at
 * 0x000000006551c19487814612e58FE06813775758 on Base), and that the
 * ERC6551Account implementation resolves owner() to the NFT holder.
 *
 * Runs against a mainnet Base fork so the canonical registry's real create2
 * math is exercised (not a mocked copy).
 */
describe("DAGENT Phase 0.5 — ERC-6551 wiring", function () {
  const REGISTRY = "0x000000006551c19487814612e58FE06813775758";
  const SALT = keccak256(toUtf8Bytes("daoagentics-v1"));

  let c: any, accountImpl: any;
  let owner: any, addr1: any;

  // This suite exercises the CANONICAL registry on a mainnet Base fork.
  // It requires the `--network base-fork` flag (anvil --fork-url mainnet.base.org).
  // On the default in-memory network, the canonical registry has no code, so we
  // skip rather than fail — CI runs the fork suite separately.
  before(async function () {
    const code = await ethers.provider.getCode(REGISTRY);
    if (code === "0x" || code === "0x0") {
      console.log("  [skip] DAGENT6551 needs --network base-fork (canonical registry has no code here)");
      this.skip();
    }
  });

  async function deploy() {
    const [o, a1] = await ethers.getSigners();
    owner = o;
    addr1 = a1;

    const f = await ethers.getContractFactory("DAGENT");
    c = await f.deploy(10_000n, 0n, 10n, 500n);
    await c.waitForDeployment();

    const af = await ethers.getContractFactory("ERC6551Account");
    accountImpl = await af.deploy();
    await accountImpl.waitForDeployment();
  }

  it("setTBAConfig accepts canonical registry + bytes32 salt", async function () {
    await deploy();
    await (await c.setTBAConfig(REGISTRY, await accountImpl.getAddress(), SALT)).wait();
    expect(await c.tbaRegistry()).to.equal(REGISTRY);
    expect(await c.tbaSalt()).to.equal(SALT);
  });

  it("tokenBoundAccount returns a deterministic non-zero address", async function () {
    // open public mint, then mint token 0 to owner
    await c.setMintConfig(0n, 10n, true);
    await (await c.connect(owner).mint(1, { value: 0n })).wait();
    const tba = await c.tokenBoundAccount(0n);
    expect(tba).to.not.equal(ZeroAddress);
    console.log("  token 0 TBA:", tba);
  });

  it("ERC6551Account owner() resolves to the NFT holder", async function () {
    await c.setMintConfig(0n, 10n, true);
    await (await c.connect(owner).mint(1, { value: 0n })).wait();
    const proxy = await c.tokenBoundAccount(0n);
    expect(proxy).to.not.equal(ZeroAddress);

    const chainId = (await ethers.provider.getNetwork()).chainId;
    const dAgentAddr = await c.getAddress();
    const registry = await ethers.getContractAt(
      [
        "function createAccount(address implementation, bytes32 salt, uint256 chainId, address tokenContract, uint256 tokenId) external returns (address account)",
      ],
      REGISTRY
    );

    // Actually deploy the proxy via the canonical registry (state-changing).
    const created = await (
      await registry.createAccount(await accountImpl.getAddress(), SALT, chainId, dAgentAddr, 0n)
    ).wait();
    const createdAddr = await c.tokenBoundAccount(0n);
    expect(createdAddr.toLowerCase()).to.equal(proxy.toLowerCase());
    console.log("  deployed proxy:", createdAddr);

    // Attach the account implementation to the deployed proxy and check owner().
    const acct = await ethers.getContractAt("ERC6551Account", createdAddr);
    expect(await acct.owner()).to.equal(owner.address);
  });
});

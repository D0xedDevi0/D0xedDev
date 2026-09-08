import { expect } from "chai";
import { ethers, getSigners, expectRevert } from "./helpers/setup.js";

describe("D0xedProphet Genesis II", function () {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function deploy(): Promise<any> {
    const F: any = await ethers.getContractFactory("D0xedProphet");
    const c = await F.deploy("ipfs://QmBASE/", 500);
    await c.waitForDeployment();
    return c;
  }

  it("deploys with locked constants", async () => {
    const c = await deploy();
    expect(await c.MAX_SUPPLY()).to.eq(1000n);
    expect(await c.MAX_PER_MINT()).to.eq(5n);
    expect(await c.name()).to.eq("D0XED PROPHET");
    expect(await c.symbol()).to.eq("PROPHET");
    expect(await c.mintPrice()).to.eq(0n);
    expect(await c.mintActive()).to.eq(false);
  });

  it("rejects mint while closed", async () => {
    const c = await deploy();
    const [, b] = await getSigners(2);
    await expect(c.connect(b).mint(1)).to.be.revertedWithCustomError(c, "MintClosed");
  });

  it("free public mint works up to per-wallet and per-mint caps", async () => {
    const c = await deploy();
    const [, b] = await getSigners(2);
    await c.setMintActive(true);
    await c.connect(b).mint(5);
    expect(await c.balanceOf(b.address)).to.eq(5n);
    await expect(c.connect(b).mint(1)).to.be.revertedWithCustomError(c, "ExceedsPerWallet");
  });

  it("respects MAX_PER_MINT", async () => {
    const c = await deploy();
    const [, b1] = await getSigners(2);
    await c.setMintActive(true);
    await expect(c.connect(b1).mint(6)).to.be.revertedWithCustomError(c, "ExceedsPerMint");
    await expect(c.connect(b1).mint(0)).to.be.revertedWithCustomError(c, "ExceedsPerMint");
  });

  it("ownerAirdrop can top the supply to exactly 1000", async () => {
    const c = await deploy();
    const [o, b1] = await getSigners(2);
    await c.setMintActive(true);
    await c.connect(b1).mint(1); // token 0
    await c.ownerAirdrop(o.address, 999); // remaining 999
    expect(await c.totalSupply()).to.eq(1000n);
    await expect(c.ownerAirdrop(o.address, 1)).to.be.revertedWithCustomError(c, "ExceedsMaxSupply");
  });

  it("tokenURI requires baseURI and formats correctly", async () => {
    const c = await deploy();
    const [, b] = await getSigners(2);
    await c.setMintActive(true);
    await c.connect(b).mint(1);
    expect(await c.tokenURI(0)).to.eq("ipfs://QmBASE/0.json");
  });

  it("royaltyInfo returns 5%", async () => {
    const c = await deploy();
    const [o] = await getSigners(1);
    const [receiver, amt] = await c.royaltyInfo(0, 1_000_000);
    expect(receiver).to.eq(o.address);
    expect(amt).to.eq(50_000n);
  });

  it("only owner can toggle/configure", async () => {
    const c = await deploy();
    const [, b] = await getSigners(2);
    await expectRevert(c.connect(b).setMintActive(true));
    await expectRevert(c.connect(b).setBaseURI("x"));
    await expectRevert(c.connect(b).withdraw());
  });
});

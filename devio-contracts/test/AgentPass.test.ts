import { expect } from "chai";
import {
  ethers,
  getSigners,
  deployMockERC20,
  getEvents,
  expectRevert,
  zeroAddress,
} from "./helpers/setup.js";

const USDC_6 = 1_000_000n; // 1 USDC (6 decimals)

describe("AgentPass (D0XED AGENT PASS)", () => {
  let usdc: any;
  let pass: any;
  let owner: any, buyer: any, alice: any;

  async function deploy() {
    usdc = await deployMockERC20("USDC", "USDC", 6);
    const Pass = await ethers.getContractFactory("AgentPass");
    pass = await Pass.deploy(250, await usdc.getAddress());
    await pass.waitForDeployment();
    await pass.setMintActive(true);
  }

  beforeEach(async () => {
    const s = await getSigners(3);
    owner = s[0]; buyer = s[1]; alice = s[2];
    await deploy();
    await usdc.mint(buyer.address, 100_000n * USDC_6); // $100k
    await usdc.connect(buyer).approve(await pass.getAddress(), 100_000n * USDC_6);
  });

  /** Mint `n` passes in chunks of 250 to stay under the EDR block-gas cap. */
  async function mintN(n: number) {
    const CHUNK = 250;
    let left = n;
    while (left > 0) {
      const q = Math.min(left, CHUNK);
      await pass.connect(buyer).mint(q);
      left -= q;
    }
  }

  it("deploys with correct constants", async () => {
    expect(await pass.MAX_SUPPLY()).to.equal(10_000n);
    expect(await pass.FOUNDER_CAP()).to.equal(1_000n);
    expect(await pass.FOUNDER_PRICE()).to.equal(10n * USDC_6);
    expect(await pass.royaltyBps()).to.equal(250n); // 2.5%
    expect(await pass.royaltyReceiver()).to.equal(owner.address);
  });

  it("mint is closed until activated", async () => {
    const Pass = await ethers.getContractFactory("AgentPass");
    const p2 = await Pass.deploy(250, await usdc.getAddress());
    await p2.waitForDeployment();
    await expectRevert(p2.mint(1));
  });

  it("mints a Genesis founder pass at 10 USDC when inactive-phase check", async () => {
    await pass.connect(buyer).mint(1); // token 0
    expect(await pass.balanceOf(buyer.address)).to.equal(1n);
    expect(await pass.ownerOf(0)).to.equal(buyer.address);
    // token 0 < FOUNDER_CAP → Genesis
    const tier = await pass.getTraitValue(0, await pass.TRAIT_TIER());
    expect(tier).to.equal(1n); // Genesis
  });

  it("exact USDC charged for a single founder mint", async () => {
    const before = await usdc.balanceOf(buyer.address);
    await pass.connect(buyer).mint(1);
    const after = await usdc.balanceOf(buyer.address);
    expect(before - after).to.equal(10n * USDC_6);
  });

  it("Genesis founder pass is soulbound (ERC-5192 style)", async () => {
    await pass.connect(buyer).mint(1);
    await expectRevert(
      pass.connect(buyer)["safeTransferFrom(address,address,uint256)"](buyer.address, alice.address, 0)
    );
    // transferFrom should also revert
    await expectRevert(
      pass.connect(buyer)["transferFrom(address,address,uint256)"](buyer.address, alice.address, 0)
    );
  });

  it("only the NFT owner can bind an operator + chat id", async () => {
    await pass.connect(buyer).mint(1);
    const OP_TRAIT = await pass.TRAIT_OPERATOR();
    const CHAT_TRAIT = await pass.TRAIT_CHAT();

    // non-owner cannot bind
    await expectRevert(
      pass.connect(alice).bindOperator(0, alice.address, 999)
    );

    await pass.connect(buyer).bindOperator(0, alice.address, 123456789);
    const opVal = await pass.getTraitValue(0, OP_TRAIT);
    const chatVal = await pass.getTraitValue(0, CHAT_TRAIT);
    // operator trait is address zero-padded to bytes32
    expect("0x" + BigInt(opVal).toString(16).padStart(40, "0")).to.equal(
      alice.address.toLowerCase()
    );
    expect(chatVal).to.equal(123456789n);
  });

  it("step pricing: token 1000 costs 12 USDC, token 2000 costs 14 USDC", async () => {
    // fill founder block (tokens 0..999) → 1000 * 10 USDC
    await mintN(1000);
    expect(await pass.totalSupply()).to.equal(1000n);

    // token 1000 (first Common) → founder + 1 block = 12 USDC
    const bal1 = await usdc.balanceOf(buyer.address);
    await pass.connect(buyer).mint(1);
    const cost1 = bal1 - await usdc.balanceOf(buyer.address);
    expect(cost1).to.equal(12n * USDC_6);

    // fill Common block 1 (tokens 1001..2000) → all 12 USDC = 12000 USDC
    await mintN(1000);
    expect(await pass.totalSupply()).to.equal(2001n);

    // token 2001 → block 2 = 14 USDC
    const bal2 = await usdc.balanceOf(buyer.address);
    await pass.connect(buyer).mint(1);
    const cost2 = bal2 - await usdc.balanceOf(buyer.address);
    expect(cost2).to.equal(14n * USDC_6);
  });

  it("Common pass (>= token 1000) is transferable", async () => {
    await mintN(1001); // tokens 0..1000; token 1000 is Common
    expect(await pass.getTraitValue(1000, await pass.TRAIT_TIER())).to.equal(0n); // Common
    await pass.connect(buyer)["safeTransferFrom(address,address,uint256)"](
      buyer.address, alice.address, 1000
    );
    expect(await pass.ownerOf(1000)).to.equal(alice.address);
  });

  it("enforces max supply 10,000", async () => {
    const Pass = await ethers.getContractFactory("AgentPass");
    const p2 = await Pass.deploy(250, await usdc.getAddress()); // supply 0
    await p2.setMintActive(true);
    await usdc.connect(buyer).approve(await p2.getAddress(), 1_000_000n * USDC_6);
    await expectRevert(p2.connect(buyer).mint(10_001));
  });

  it("supports IERC2981 royalty (2.5%) and IERC7496 + ERC721A interfaces", async () => {
    const IID_2981 = "0x2a55205a";
    const IID_7496 = "0x638453e4";
    expect(await pass.supportsInterface(IID_2981)).to.equal(true);
    expect(await pass.supportsInterface(IID_7496)).to.equal(true);
    expect(await pass.supportsInterface("0x80ac58cd")).to.equal(true); // ERC721
    const [, royalty] = await pass.royaltyInfo(0, 100n * USDC_6);
    expect(royalty).to.equal(2_500_000n); // 100 USDC * 2.5% = 2.5 USDC
  });

  it("owner withdraws USDC proceeds", async () => {
    await pass.connect(buyer).mint(3);
    const before = await usdc.balanceOf(owner.address);
    await pass.withdrawUSDC();
    const after = await usdc.balanceOf(owner.address);
    expect(after - before).to.equal(30n * USDC_6);
  });

  it("emits PassMinted with founder tier on first mint", async () => {
    const tx = await pass.connect(buyer).mint(1);
    const events = await getEvents(tx, pass, "PassMinted");
    expect(events.length).to.equal(1);
    expect(events[0].args.tokenId).to.equal(0n);
    expect(events[0].args.tier).to.equal(1n); // Genesis
    expect(events[0].args.price).to.equal(10n * USDC_6);
  });

  it("returns a valid Base64 data-URI tokenURI", async () => {
    await pass.connect(buyer).mint(1);
    const uri = await pass.tokenURI(0);
    expect(uri.startsWith("data:application/json;base64,")).to.equal(true);
    const json = JSON.parse(Buffer.from(uri.split(",")[1], "base64").toString());
    expect(json.name).to.equal("D0XED AGENT PASS #0");
    expect(json.image.startsWith("data:image/svg+xml;base64,")).to.equal(true);
  });
});
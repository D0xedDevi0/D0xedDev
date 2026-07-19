import { expect } from "chai";
import {
  ethers,
  networkHelpers,
  parseEther,
  ZeroAddress,
  expectRevert,
  getEvents,
} from "./helpers/setup.js";

/**
 * D0xedDev identity-mint test suite.
 *
 * Covers: deployment invariants, gated public mint, ERC721A batch behaviour,
 * maxSupply / maxPerTx / value guards, IERC2981 royalties, interface detection
 * (the v4 ERC721A supportsInterface gotcha), owner admin, Helixa linking, and
 * ERC721AQueryable reads.
 */
describe("D0xedDev Identity Mint", function () {
  let c: any;
  let owner: any, addr1: any, addr2: any;

  // Constructor defaults used across most tests.
  const MAX_SUPPLY = 10_000n;
  const BASE_URI = "ipfs://test/";
  const ROYALTY_BPS = 500n; // 5%

  async function deploy(overrides: Partial<{
    maxSupply: bigint;
    mintPrice: bigint;
    maxPerTx: bigint;
    baseURI: string;
    royaltyBps: bigint;
  }> = {}) {
    const D0xedDev = await ethers.getContractFactory("D0xedDev");
    return D0xedDev.deploy(
      overrides.maxSupply ?? MAX_SUPPLY,
      overrides.mintPrice ?? 0n,
      overrides.maxPerTx ?? 50n,
      overrides.baseURI ?? BASE_URI,
      overrides.royaltyBps ?? ROYALTY_BPS,
    );
  }

  beforeEach(async function () {
    [owner, addr1, addr2] = await ethers.getSigners();
    c = await deploy();
    await c.waitForDeployment();
  });

  // ── Deployment invariants ───────────────────────────────────────────
  describe("Deployment", function () {
    it("sets name / symbol / supply / royalty correctly", async function () {
      expect(await c.name()).to.equal("D0xed Dev");
      expect(await c.symbol()).to.equal("D0XDEV");
      expect(await c.maxSupply()).to.equal(MAX_SUPPLY);
      expect(await c.royaltyBps()).to.equal(ROYALTY_BPS);
      expect(await c.royaltyReceiver()).to.equal(owner.address);
    });

    it("starts mint inactive and deployer is owner", async function () {
      expect(await c.mintActive()).to.equal(false);
      expect(await c.owner()).to.equal(owner.address);
    });

    it("initialises the next token id at 0 (ERC721A convention)", async function () {
      expect(await c.nextTokenId()).to.equal(0n);
    });

    it("rejects zero maxSupply + >10% royalty at construction", async function () {
      await expectRevert(deploy({ maxSupply: 0n }));
      await expectRevert(deploy({ royaltyBps: 1001n }));
    });
  });

  // ── Gated public mint ───────────────────────────────────────────────
  describe("Public mint", function () {
    it("reverts while mint is closed", async function () {
      await expectRevert(c.connect(addr1).mint(1));
    });

    it("mints after owner activates, assigning sequential ids from 0", async function () {
      await c.setMintConfig(0n, 50n, true);
      const tx = await c.connect(addr1).mint(1);
      expect(await c.balanceOf(addr1.address)).to.equal(1n);
      expect(await c.nextTokenId()).to.equal(1n);
      expect(await c.ownerOf(0)).to.equal(addr1.address);
      const ev = await getEvents(tx, c, "Transfer");
      expect(ev.length).to.equal(1);
    });

    it("charges mintPrice * quantity and reverts on wrong value", async function () {
      const price = parseEther("0.01");
      await c.setMintConfig(price, 50n, true);
      // underpay
      await expectRevert(
        c.connect(addr1).mint(2, { value: parseEther("0.01") }),
      );
      // correct pay
      const tx = await c.connect(addr1).mint(2, { value: parseEther("0.02") });
      expect(await c.balanceOf(addr1.address)).to.equal(2n);
      const ev = await getEvents(tx, c, "Transfer");
      expect(ev.length).to.equal(2); // ERC721A emits one Transfer per token id
    });

    it("enforces maxPerTx", async function () {
      await c.setMintConfig(0n, 50n, true);
      await expectRevert(c.connect(addr1).mint(51));
      const tx = await c.connect(addr1).mint(50);
      expect(await c.balanceOf(addr1.address)).to.equal(50n);
      expect((await getEvents(tx, c, "Transfer")).length).to.equal(50);
    });

    it("enforces maxSupply cap", async function () {
      const small = await deploy({ maxSupply: 5n, maxPerTx: 10n });
      await small.waitForDeployment();
      await small.setMintConfig(0n, 10n, true);
      await small.mint(5);
      await expectRevert(small.mint(1)); // 6th would exceed cap of 5
    });
  });

  // ── ERC721AQueryable ────────────────────────────────────────────────
  describe("Queryable", function () {
    it("tokensOfOwner reflects batched mints", async function () {
      await c.setMintConfig(0n, 50n, true);
      await c.connect(addr1).mint(50);
      const owned = await c.tokensOfOwner(addr1.address);
      expect(owned.length).to.equal(50n);
      expect(owned[0]).to.equal(0n);
      expect(owned[49]).to.equal(49n);
    });
  });

  // ── Royalties + interface detection ─────────────────────────────────
  describe("Royalties & ERC165", function () {
    it("reports IERC2981 royalty = salePrice * bps / 10000", async function () {
      const [recv, amt] = await c.royaltyInfo(0, 10_000n);
      expect(recv).to.equal(owner.address);
      expect(amt).to.equal(500n); // 5% of 10000
    });

    it("detects ERC165 / ERC721 / ERC2981 but not a bogus id", async function () {
      expect(await c.supportsInterface("0x01ffc9a7")).to.equal(true); // ERC165
      expect(await c.supportsInterface("0x80ac58cd")).to.equal(true); // ERC721
      expect(await c.supportsInterface("0x2a55205a")).to.equal(true); // ERC2981
      expect(await c.supportsInterface("0xffffffff")).to.equal(false);
    });
  });

  // ── Owner admin ─────────────────────────────────────────────────────
  describe("Admin", function () {
    it("ownerMint bypasses mint state + price, still respects supply", async function () {
      await c.ownerMint(addr2.address, 10);
      expect(await c.balanceOf(addr2.address)).to.equal(10n);
      // supply cap still enforced for owner
      const small = await deploy({ maxSupply: 3n });
      await small.waitForDeployment();
      await expectRevert(small.ownerMint(addr2.address, 4));
    });

    it("setMintConfig flips state + price", async function () {
      const price = parseEther("0.005");
      const tx = await c.setMintConfig(price, 25n, true);
      expect(await c.mintPrice()).to.equal(price);
      expect(await c.maxPerTx()).to.equal(25n);
      expect(await c.mintActive()).to.equal(true);
      expect((await getEvents(tx, c, "MintConfigUpdated")).length).to.equal(1);
    });

    it("setBaseURI updates metadata base", async function () {
      await c.setBaseURI("https://d0xeddev.com/api/token/");
      // tokenURI reverts for a nonexistent token in ERC721A — mint one first.
      await c.ownerMint(owner.address, 1); // token 0
      expect(await c.tokenURI(0)).to.equal("https://d0xeddev.com/api/token/0");
    });

    it("setRoyalty updates receiver + bps", async function () {
      await c.setRoyalty(addr2.address, 750n);
      expect(await c.royaltyReceiver()).to.equal(addr2.address);
      expect(await c.royaltyBps()).to.equal(750n);
      const [, amt] = await c.royaltyInfo(0, 10_000n);
      expect(amt).to.equal(750n);
    });

    it("withdraw sends contract balance to owner", async function () {
      const price = parseEther("0.01");
      await c.setMintConfig(price, 50n, true);
      await c.connect(addr1).mint(3, { value: parseEther("0.03") });
      expect(await ethers.provider.getBalance(await c.getAddress())).to.equal(
        parseEther("0.03"),
      );
      const before = await ethers.provider.getBalance(owner.address);
      const tx = await c.withdraw();
      const receipt = await tx.wait();
      const gasUsed = receipt.gasUsed * receipt.gasPrice;
      const after = await ethers.provider.getBalance(owner.address);
      // owner received the 0.03 ETH minus gas
      expect(after - before + gasUsed).to.equal(parseEther("0.03"));
    });

    it("blocks admin functions from non-owner", async function () {
      await expectRevert(c.connect(addr1).setMintConfig(0n, 50n, true));
      await expectRevert(c.connect(addr1).ownerMint(addr2.address, 1));
      await expectRevert(c.connect(addr1).setBaseURI("x"));
      await expectRevert(c.connect(addr1).withdraw());
    });
  });

  // ── Helixa binding ──────────────────────────────────────────────────
  describe("Helixa link", function () {
    beforeEach(async function () {
      await c.setMintConfig(0n, 50n, true);
      await c.ownerMint(addr1.address, 1); // token 0
    });

    it("only owner can link, and kind must be 1 (agent) or 2 (human)", async function () {
      await expectRevert(c.connect(addr1).linkHelixa(0, 59322, 1));
      await expectRevert(c.linkHelixa(0, 59322, 3)); // invalid kind
      await expectRevert(c.linkHelixa(0, 59322, 0)); // 0 = unbound
    });

    it("stores agentId + kind and emits HelixaLinked", async function () {
      const tx = await c.linkHelixa(0, 59322, 1);
      expect(await c.tokenHelixaAgentId(0)).to.equal(59322n);
      expect(await c.tokenKind(0)).to.equal(1n);
      const ev = await getEvents(tx, c, "HelixaLinked");
      expect(ev.length).to.equal(1);
      expect(ev[0].args[0]).to.equal(0n); // tokenId
      expect(ev[0].args[1]).to.equal(59322n); // agentId
      expect(ev[0].args[2]).to.equal(1n); // kind
    });

    it("supports the human kind (2) for Cody's human Helixa id", async function () {
      await c.linkHelixa(0, 1424, 2);
      expect(await c.tokenHelixaAgentId(0)).to.equal(1424n);
      expect(await c.tokenKind(0)).to.equal(2n);
    });
  });
});

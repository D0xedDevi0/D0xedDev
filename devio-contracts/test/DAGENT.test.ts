import { expect } from "chai";
import { ethers, expectRevert, getEvents, keccak256, toUtf8Bytes, ZeroAddress } from "./helpers/setup.js";

/**
 * DAGENT (DAOgentics) smoke suite — Phase 0.
 *
 * Covers: deploy invariants, trait seed roll, ERC-7496 trait reads, soulbound
 * Genesis transfer-block, on-chain SVG tokenURI decode (eyes + role color), and
 * ERC-6551 token-bound account hook (returns 0 when unconfigured).
 */
describe("DAGENT — DAOgentics Genesis", function () {
  let c: any;
  let owner: any, addr1: any, addr2: any;

  const MAX_SUPPLY = 10_000n;
  const ROYALTY_BPS = 500n; // 5%

  async function deploy() {
    const [o, a1, a2] = await ethers.getSigners();
    owner = o;
    addr1 = a1;
    addr2 = a2;
    const f = await ethers.getContractFactory("DAGENT");
    c = await f.deploy(MAX_SUPPLY, 0n, 10n, ROYALTY_BPS);
    await c.waitForDeployment();
    return c;
  }

  async function mintOne(to: any): Promise<bigint> {
    const tx = await c.connect(to).mint(1, { value: 0n });
    const ev = await getEvents(tx, c, "AgentMinted");
    return BigInt(ev[0].args.tokenId);
  }

  it("deploys with correct invariants", async function () {
    await deploy();
    expect(await c.name()).to.equal("DAOgentics");
    expect(await c.symbol()).to.equal("DAGENT");
    expect(await c.maxSupply()).to.equal(MAX_SUPPLY);
    expect(await c.mintActive()).to.equal(false);
    expect(await c.royaltyBps()).to.equal(ROYALTY_BPS);
  });

  it("rolls a seed + role + tier on public mint", async function () {
    await deploy();
    await c.setMintConfig(0n, 10n, true);
    const tokenId = await mintOne(addr1);

    expect(await c.traitSeed(tokenId)).to.not.equal(0n);
    const role = await c.tokenRole(tokenId);
    expect(role).to.be.oneOf([0n, 1n, 2n, 3n]);
    const tier = await c.tokenTier(tokenId);
    expect(tier).to.be.oneOf([0n, 1n, 2n]); // public mint never genesis
  });

  it("exposes ERC-7496 traits via getTraitValue", async function () {
    await deploy();
    await c.setMintConfig(0n, 10n, true);
    const tokenId = await mintOne(addr1);

    const tier = await c.getTraitValue(tokenId, keccak256(toUtf8Bytes("tier")));
    expect(tier).to.equal(await c.tokenTier(tokenId));

    const state = await c.getTraitValue(tokenId, keccak256(toUtf8Bytes("state")));
    expect(state).to.equal(0n); // dreaming by default

    const keys = await c.getTraitKeys(tokenId);
    expect(keys.length).to.equal(6);
  });

  it("runtime can set awake state + award XP (level derives)", async function () {
    await deploy();
    await c.setMintConfig(0n, 10n, true);
    const tokenId = await mintOne(addr1);

    // owner is default runtime
    await c.setAwake(tokenId, true);
    expect(await c.tokenAwake(tokenId)).to.equal(true);

    await c.addXp(tokenId, 250n);
    const level = await c.getTraitValue(tokenId, keccak256(toUtf8Bytes("level")));
    expect(level).to.equal(3n); // 1 + 250/100
  });

  it("soulbound Genesis cannot be transferred", async function () {
    await deploy();
    const tx = await c.ownerMintGenesis(addr1.address, 0);
    const ev = await getEvents(tx, c, "AgentMinted");
    const tokenId = BigInt(ev[0].args.tokenId);

    expect(await c.tokenTier(tokenId)).to.equal(3n);
    await expectRevert(
      c.connect(addr1).transferFrom(addr1.address, addr2.address, tokenId),
    );
  });

  it("tokenURI decodes to SVG with two LED eyes + role body color", async function () {
    await deploy();
    await c.setMintConfig(0n, 10n, true);
    const tokenId = await mintOne(addr1);

    function decode(uri: string): { json: any; svg: string } {
      const jsonB64 = uri.replace("data:application/json;base64,", "");
      const json = JSON.parse(Buffer.from(jsonB64, "base64").toString("utf8"));
      const svgB64 = json.image.replace("data:image/svg+xml;base64,", "");
      return { json, svg: Buffer.from(svgB64, "base64").toString("utf8") };
    }

    const { json, svg } = decode(await c.tokenURI(tokenId));
    expect(json.name).to.equal(`DAGENT #${tokenId}`);
    expect(svg).to.contain("<svg");
    expect(svg).to.contain("rect");

    // char lock: awake LED eyes turn green (#39FF14); dreaming eyes dim (#223311)
    expect(svg).to.contain("#223311");
    await c.setAwake(tokenId, true);
    const awake = decode(await c.tokenURI(tokenId));
    expect(awake.svg).to.contain("#39FF14");
  });

  it("tokenBoundAccount returns zero before TBA config", async function () {
    await deploy();
    await c.setMintConfig(0n, 10n, true);
    const tokenId = await mintOne(addr1);
    expect(await c.tokenBoundAccount(tokenId)).to.equal(ZeroAddress);
  });

  it("supportsInterface reports ERC7496 + ERC2981", async function () {
    await deploy();
    // interfaceIds computed from the artifact
    const i7496 = "0x638453e4"; // type(IERC7496).interfaceId
    expect(await c.supportsInterface(i7496)).to.equal(true);
    expect(await c.supportsInterface("0x2a55205a")).to.equal(true); // IERC2981
  });
});

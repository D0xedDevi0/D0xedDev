/**
 * @file test/ignition-modules.test.ts
 * @description CI dry-run for the Hardhat Ignition deployment modules. Each
 *              module is actually deployed against the in-process network via
 *              the ignition helper, so constructor args, parameters, and the
 *              post-deploy calls (vesting, timelock role wiring) are exercised
 *              on every CI run — even though CI never touches a real network.
 *
 *              Modules needing external mainnet addresses are exercised against
 *              mock token/router/factory addresses (Flywheel); the Uniswap pool
 *              is a script interaction (not an Ignition module) and is out of
 *              scope here.
 */
import { expect } from "chai";
import { network } from "hardhat";

import DevioModule from "../ignition/modules/Devio.js";
import AnchorModule from "../ignition/modules/Anchor.js";
import BadgeModule from "../ignition/modules/Badge.js";
import StakingModule from "../ignition/modules/Staking.js";
import GovernanceModule from "../ignition/modules/Governance.js";
import FlywheelModule from "../ignition/modules/Flywheel.js";
import DeployAllModule from "../ignition/modules/DeployAll.js";

type Connection = Awaited<ReturnType<typeof network.connect>>;

describe("Ignition deployment modules (dry-run)", function () {
  let ethers: Connection["ethers"];
  // hardhat-ignition-ethers exposes `ignition` on the connection.
  let ignition: Connection["ignition"];

  before(async function () {
    const connection = await network.connect();
    ethers = connection.ethers;
    ignition = connection.ignition;
  });

  it("Devio: deploys the token and creates the three vesting schedules", async function () {
    const [, founder, coreDev, advisor] = await ethers.getSigners();
    const { devio } = await ignition.deploy(DevioModule, {
      parameters: {
        Devio: {
          founderWallet: founder.address,
          coreDevWallet: coreDev.address,
          advisorWallet: advisor.address,
        },
      },
    });

    expect(await devio.totalSupply()).to.equal(await devio.TOTAL_SUPPLY());
    // 100M + 60M + 40M = 200M locked in the token contract by vesting.
    expect(await devio.balanceOf(await devio.getAddress())).to.equal(
      ethers.parseEther("200000000"),
    );
  });

  it("Anchor: deploys with the deployer as owner", async function () {
    const [deployer] = await ethers.getSigners();
    const { anchor } = await ignition.deploy(AnchorModule);
    expect(await anchor.owner()).to.equal(deployer.address);
  });

  it("Badge: deploys with default collection parameters", async function () {
    const { badge } = await ignition.deploy(BadgeModule);
    expect(await badge.symbol()).to.equal("DBADGE");
  });

  it("Staking: deploys pointed at an existing token address", async function () {
    const token = await ethers.deployContract("MockERC20", ["Mock DEVIO", "DEVIO", 18]);
    const tokenAddress = await token.getAddress();
    const { staking } = await ignition.deploy(StakingModule, {
      parameters: { Staking: { devioToken: tokenAddress } },
    });
    expect(await staking.devio()).to.equal(tokenAddress);
  });

  it("Governance: deploys timelock + governor and wires the roles", async function () {
    const [deployer] = await ethers.getSigners();
    const votes = await ethers.deployContract("MockERC20Votes", ["Votes", "VOTE"]);
    const { timelock, governor } = await ignition.deploy(GovernanceModule, {
      parameters: { Governance: { votesToken: await votes.getAddress() } },
    });

    // Governor is wired to the timelock.
    expect(await governor.timelock()).to.equal(await timelock.getAddress());
    // Governor holds PROPOSER_ROLE; deployer has renounced DEFAULT_ADMIN.
    const proposerRole = await timelock.PROPOSER_ROLE();
    const adminRole = await timelock.DEFAULT_ADMIN_ROLE();
    expect(await timelock.hasRole(proposerRole, await governor.getAddress())).to.equal(true);
    expect(await timelock.hasRole(adminRole, deployer.address)).to.equal(false);
  });

  it("Flywheel: deploys against (mock) token / router / factory addresses", async function () {
    const [deployer] = await ethers.getSigners();
    const devio = await ethers.deployContract("MockERC20", ["Mock DEVIO", "DEVIO", 18]);
    const usdc = await ethers.deployContract("MockERC20", ["Mock USDC", "USDC", 6]);
    const router = await ethers.deployContract("MockAerodromeRouter", [await devio.getAddress()]);

    const { flywheel } = await ignition.deploy(FlywheelModule, {
      parameters: {
        Flywheel: {
          devioToken: await devio.getAddress(),
          usdc: await usdc.getAddress(),
          aerodromeRouter: await router.getAddress(),
          // The constructor null-checks all addresses; the factory just needs to be
          // non-zero (it isn't required to be a live contract), so an EOA works here.
          aerodromeFactory: deployer.address,
          burnPercentageBps: 1000n,
        },
      },
    });

    expect(await flywheel.devio()).to.equal(await devio.getAddress());
    expect(await flywheel.burnPercentageBps()).to.equal(1000n);
  });

  it("DeployAll: deploys token + staking + governance in one composite run", async function () {
    const [deployer, founder, coreDev, advisor] = await ethers.getSigners();
    const { devio, staking, timelock, governor } = await ignition.deploy(DeployAllModule, {
      parameters: {
        DeployAll: {
          founderWallet: founder.address,
          coreDevWallet: coreDev.address,
          advisorWallet: advisor.address,
        },
      },
    });

    // Staking + governance are wired to the freshly-deployed DEVIO.
    expect(await staking.devio()).to.equal(await devio.getAddress());
    expect(await governor.timelock()).to.equal(await timelock.getAddress());
    // Deployer admin renounced => governance is fully on-chain.
    const adminRole = await timelock.DEFAULT_ADMIN_ROLE();
    expect(await timelock.hasRole(adminRole, deployer.address)).to.equal(false);
  });
});

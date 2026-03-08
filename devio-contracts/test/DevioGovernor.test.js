import { expect } from 'chai';
import hre from 'hardhat';

describe('DevioGovernor', function () {
  let governor;
  let timelock;
  let mockToken;
  let owner, proposer, voter1, voter2, executor;

  const MIN_TIMELOCK_DELAY = 2 * 24 * 60 * 60; // 48 hours in seconds
  const VOTING_DELAY = 1;    // 1 block
  const VOTING_PERIOD = 50400; // ~7 days
  const PROPOSAL_THRESHOLD = hre.ethers.parseEther('100000'); // 100k DEVIO
  const QUORUM_NUMERATOR = 4; // 4%

  // Helper: fast-forward N blocks
  async function mineBlocks(n) {
    for (let i = 0; i < n; i++) {
      await hre.network.provider.send('evm_mine');
    }
  }

  // Helper: fast-forward time
  async function increaseTime(seconds) {
    await hre.network.provider.send('evm_increaseTime', [seconds]);
    await hre.network.provider.send('evm_mine');
  }

  // Helper: expect a transaction to revert
  async function expectRevert(promise) {
    let threw = false;
    try {
      await promise;
    } catch {
      threw = true;
    }
    expect(threw, 'Expected transaction to revert').to.be.true;
  }

  beforeEach(async function () {
    [owner, proposer, voter1, voter2, executor] = await hre.ethers.getSigners();

    // Deploy a minimal ERC20Votes token for testing
    const MockVotes = await hre.ethers.getContractFactory('MockERC20Votes');
    mockToken = await MockVotes.deploy('Mock DEVIO', 'DEVIO');
    await mockToken.waitForDeployment();

    // Mint tokens for governance participants
    const largeSupply = hre.ethers.parseEther('10000000'); // 10M total
    await mockToken.mint(proposer.address, hre.ethers.parseEther('200000')); // above threshold
    await mockToken.mint(voter1.address, hre.ethers.parseEther('4000000'));  // large voter
    await mockToken.mint(voter2.address, hre.ethers.parseEther('2000000'));  // large voter
    await mockToken.mint(owner.address, largeSupply);

    // Self-delegate to activate voting power
    await mockToken.connect(proposer).delegate(proposer.address);
    await mockToken.connect(voter1).delegate(voter1.address);
    await mockToken.connect(voter2).delegate(voter2.address);
    await mockToken.connect(owner).delegate(owner.address);

    // Mine a block so delegation checkpoints are recorded
    await hre.network.provider.send('evm_mine');

    // Deploy Timelock
    const DevioTimelock = await hre.ethers.getContractFactory('DevioTimelock');
    timelock = await DevioTimelock.deploy(
      MIN_TIMELOCK_DELAY,
      [],  // proposers (will be set to governor)
      [],  // executors (will be set to executor address)
      owner.address  // admin
    );
    await timelock.waitForDeployment();

    // Deploy Governor
    const DevioGovernor = await hre.ethers.getContractFactory('DevioGovernor');
    governor = await DevioGovernor.deploy(
      await mockToken.getAddress(),
      await timelock.getAddress()
    );
    await governor.waitForDeployment();

    // Grant governor the PROPOSER_ROLE and EXECUTOR_ROLE on the timelock
    const PROPOSER_ROLE = await timelock.PROPOSER_ROLE();
    const EXECUTOR_ROLE = await timelock.EXECUTOR_ROLE();
    const CANCELLER_ROLE = await timelock.CANCELLER_ROLE();
    const DEFAULT_ADMIN_ROLE = await timelock.DEFAULT_ADMIN_ROLE();

    await timelock.grantRole(PROPOSER_ROLE, await governor.getAddress());
    await timelock.grantRole(CANCELLER_ROLE, await governor.getAddress());
    await timelock.grantRole(EXECUTOR_ROLE, hre.ethers.ZeroAddress); // allow anyone to execute
    // Revoke admin role from deployer to make governance fully on-chain
    await timelock.revokeRole(DEFAULT_ADMIN_ROLE, owner.address);
  });

  // ── Deployment ─────────────────────────────────────────────────────

  describe('Deployment', function () {
    it('should have the correct name', async function () {
      expect(await governor.name()).to.equal('DevioGovernor');
    });

    it('should store the token address', async function () {
      expect(await governor.token()).to.equal(await mockToken.getAddress());
    });

    it('should have correct votingDelay', async function () {
      expect(await governor.votingDelay()).to.equal(BigInt(VOTING_DELAY));
    });

    it('should have correct votingPeriod', async function () {
      expect(await governor.votingPeriod()).to.equal(BigInt(VOTING_PERIOD));
    });

    it('should have correct proposalThreshold', async function () {
      expect(await governor.proposalThreshold()).to.equal(PROPOSAL_THRESHOLD);
    });

    it('should report quorumNumerator as 4', async function () {
      expect(await governor.quorumNumerator()).to.equal(BigInt(QUORUM_NUMERATOR));
    });
  });

  // ── Voting power ───────────────────────────────────────────────────

  describe('Voting power', function () {
    it('should return voting power for a delegated holder', async function () {
      const blockNum = await hre.ethers.provider.getBlockNumber();
      const vp = await governor.getVotes(voter1.address, blockNum - 1);
      expect(vp).to.equal(hre.ethers.parseEther('4000000'));
    });

    it('should return zero voting power for undelegated holder', async function () {
      // Use a fresh signer (index 7) that has not been used in beforeEach
      const signers = await hre.ethers.getSigners();
      const undelegated = signers[7];
      await mockToken.mint(undelegated.address, hre.ethers.parseEther('1000'));
      // No delegation call — votes should be zero
      // Mine a block so the mint is in a past block (getPastVotes requires a past block)
      await hre.network.provider.send('evm_mine');
      const blockNum = await hre.ethers.provider.getBlockNumber();
      const vp = await governor.getVotes(undelegated.address, blockNum - 1);
      expect(vp).to.equal(0n);
    });
  });

  // ── Quorum ─────────────────────────────────────────────────────────

  describe('Quorum', function () {
    it('should compute quorum as 4% of total supply at given block', async function () {
      const blockNum = await hre.ethers.provider.getBlockNumber();
      const totalSupply = await mockToken.totalSupply();
      const expectedQuorum = (totalSupply * 4n) / 100n;
      const actualQuorum = await governor.quorum(blockNum - 1);
      expect(actualQuorum).to.equal(expectedQuorum);
    });
  });

  // ── Proposal lifecycle ─────────────────────────────────────────────

  describe('Proposal lifecycle', function () {
    let proposalId;
    // Simple no-op proposal: call address(0) with 0 ETH and empty calldata
    const targets = [];
    const values = [];
    const calldatas = [];
    const description = 'Test proposal: adjust burn parameters';

    beforeEach(async function () {
      // Use a non-zero target to avoid the empty-call revert; call governor itself (castVote is harmless)
      const tx = await governor.connect(proposer).propose(
        [await governor.getAddress()],
        [0n],
        ['0x'],
        description
      );
      const receipt = await tx.wait();
      // Extract proposalId from ProposalCreated event
      const iface = governor.interface;
      for (const log of receipt.logs) {
        try {
          const parsed = iface.parseLog(log);
          if (parsed && parsed.name === 'ProposalCreated') {
            proposalId = parsed.args[0];
          }
        } catch { /* skip */ }
      }
      expect(proposalId, 'proposalId should be set').to.not.be.undefined;
    });

    it('should create a proposal in Pending state', async function () {
      // ProposalState.Pending = 0
      expect(await governor.state(proposalId)).to.equal(0n);
    });

    it('should transition to Active state after voting delay', async function () {
      await mineBlocks(VOTING_DELAY + 1);
      // ProposalState.Active = 1
      expect(await governor.state(proposalId)).to.equal(1n);
    });

    it('should allow casting For, Against, and Abstain votes', async function () {
      await mineBlocks(VOTING_DELAY + 1);

      // voter1 votes For (1)
      await governor.connect(voter1).castVote(proposalId, 1);
      // voter2 votes Against (0)
      await governor.connect(voter2).castVote(proposalId, 0);

      const [againstVotes, forVotes, abstainVotes] = await governor.proposalVotes(proposalId);
      expect(forVotes).to.equal(hre.ethers.parseEther('4000000'));
      expect(againstVotes).to.equal(hre.ethers.parseEther('2000000'));
      expect(abstainVotes).to.equal(0n);
    });

    it('should succeed when For votes exceed quorum and Against', async function () {
      await mineBlocks(VOTING_DELAY + 1);

      // voter1 (4M) and owner (10M) vote For — well above quorum
      await governor.connect(voter1).castVote(proposalId, 1);
      await governor.connect(owner).castVote(proposalId, 1);

      // End voting period
      await mineBlocks(VOTING_PERIOD + 1);

      // ProposalState.Succeeded = 4
      expect(await governor.state(proposalId)).to.equal(4n);
    });

    it('should be Defeated when Against votes exceed For votes', async function () {
      await mineBlocks(VOTING_DELAY + 1);

      // voter2 (2M) votes Against, voter1 (4M) votes Against — no For votes
      await governor.connect(voter1).castVote(proposalId, 0);
      await governor.connect(voter2).castVote(proposalId, 0);

      await mineBlocks(VOTING_PERIOD + 1);

      // ProposalState.Defeated = 3
      expect(await governor.state(proposalId)).to.equal(3n);
    });

    it('should be Defeated when quorum is not reached', async function () {
      await mineBlocks(VOTING_DELAY + 1);

      // Only voter2 (2M) votes For; total supply is ~16M so quorum is 4% = 640k — 2M exceeds that.
      // Instead test with a very small amount — mint a fresh signer with minimal tokens
      const [,,,,, smallHolder] = await hre.ethers.getSigners();
      await mockToken.mint(smallHolder.address, hre.ethers.parseEther('1000'));
      await mockToken.connect(smallHolder).delegate(smallHolder.address);
      await hre.network.provider.send('evm_mine');

      // smallHolder (1000 DEVIO) votes For; 1000 < quorum (4% of ~16M = 640k) → Defeated
      // Note: smallHolder's voting power checkpoint is after the snapshot, so their votes don't count
      // The proposal snapshot was taken at proposal creation, so smallHolder has no recorded votes.
      // End voting period — no eligible votes cast
      await mineBlocks(VOTING_PERIOD + 1);

      // ProposalState.Defeated = 3 (quorum not met)
      expect(await governor.state(proposalId)).to.equal(3n);
    });

    it('should prevent double voting', async function () {
      await mineBlocks(VOTING_DELAY + 1);
      await governor.connect(voter1).castVote(proposalId, 1);
      await expectRevert(governor.connect(voter1).castVote(proposalId, 1));
    });

    it('should revert proposing below threshold', async function () {
      const [,,,,,, belowThreshold] = await hre.ethers.getSigners();
      await mockToken.mint(belowThreshold.address, hre.ethers.parseEther('50000'));
      await mockToken.connect(belowThreshold).delegate(belowThreshold.address);
      await hre.network.provider.send('evm_mine');

      await expectRevert(
        governor.connect(belowThreshold).propose(
          [await governor.getAddress()],
          [0n],
          ['0x'],
          'Underpowered proposal'
        )
      );
    });
  });
});

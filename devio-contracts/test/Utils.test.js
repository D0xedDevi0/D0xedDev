/**
 * @file Utils.test.js
 * @description Tests for utility/module contracts:
 *   DevioTimelock, DevioLPLock, DevioBadge, DevioRiskManager,
 *   DevioTreasuryManager, DevioExecutionGuard, DevioFallbackHandler.
 */
import { expect } from 'chai';
import hre from 'hardhat';
import { expectRevert, getEvents, increaseTime } from './helpers/setup.js';

// ── DevioTimelock ────────────────────────────────────────────────────────────

describe('DevioTimelock', function () {
  let timelock;
  let owner, proposer, executor;

  const MIN_DELAY = 2 * 24 * 60 * 60; // 48 hours

  beforeEach(async function () {
    [owner, proposer, executor] = await hre.ethers.getSigners();
    const DevioTimelock = await hre.ethers.getContractFactory('DevioTimelock');
    timelock = await DevioTimelock.deploy(
      MIN_DELAY,
      [proposer.address],
      [executor.address],
      owner.address
    );
    await timelock.waitForDeployment();
  });

  it('should deploy with correct min delay', async function () {
    expect(await timelock.getMinDelay()).to.equal(BigInt(MIN_DELAY));
  });

  it('should grant PROPOSER_ROLE to proposer', async function () {
    const PROPOSER_ROLE = await timelock.PROPOSER_ROLE();
    expect(await timelock.hasRole(PROPOSER_ROLE, proposer.address)).to.be.true;
  });

  it('should grant EXECUTOR_ROLE to executor', async function () {
    const EXECUTOR_ROLE = await timelock.EXECUTOR_ROLE();
    expect(await timelock.hasRole(EXECUTOR_ROLE, executor.address)).to.be.true;
  });

  it('should grant DEFAULT_ADMIN_ROLE to admin', async function () {
    const DEFAULT_ADMIN_ROLE = await timelock.DEFAULT_ADMIN_ROLE();
    expect(await timelock.hasRole(DEFAULT_ADMIN_ROLE, owner.address)).to.be.true;
  });

  it('should accept ETH via receive()', async function () {
    await owner.sendTransaction({ to: await timelock.getAddress(), value: hre.ethers.parseEther('1') });
    const bal = await hre.ethers.provider.getBalance(await timelock.getAddress());
    expect(bal).to.equal(hre.ethers.parseEther('1'));
  });
});

// ── DevioLPLock ──────────────────────────────────────────────────────────────

describe('DevioLPLock', function () {
  let lpLock;
  let lpToken;
  let owner, beneficiary;

  const LOCK_DURATION = 7 * 24 * 60 * 60; // 7 days
  const LOCK_AMOUNT = hre.ethers.parseEther('1000');

  beforeEach(async function () {
    [owner, beneficiary] = await hre.ethers.getSigners();

    const MockERC20 = await hre.ethers.getContractFactory('MockERC20');
    lpToken = await MockERC20.deploy('LP Token', 'LP', 18);
    await lpToken.waitForDeployment();

    const block = await hre.ethers.provider.getBlock('latest');
    const unlockTime = BigInt(block.timestamp) + BigInt(LOCK_DURATION);
    const DevioLPLock = await hre.ethers.getContractFactory('DevioLPLock');
    lpLock = await DevioLPLock.deploy(
      await lpToken.getAddress(),
      beneficiary.address,
      unlockTime
    );
    await lpLock.waitForDeployment();
  });

  describe('Deployment', function () {
    it('should store lpToken address', async function () {
      expect(await lpLock.lpToken()).to.equal(await lpToken.getAddress());
    });

    it('should store beneficiary address', async function () {
      expect(await lpLock.beneficiary()).to.equal(beneficiary.address);
    });

    it('should report positive time remaining', async function () {
      expect(await lpLock.timeRemaining()).to.be.gt(0n);
    });

    it('should revert construction with zero lp token', async function () {
      const DevioLPLock = await hre.ethers.getContractFactory('DevioLPLock');
      const block2 = await hre.ethers.provider.getBlock('latest');
      await expectRevert(
        DevioLPLock.deploy(hre.ethers.ZeroAddress, beneficiary.address, BigInt(block2.timestamp) + 3600n)
      );
    });

    it('should revert construction with unlock time in the past', async function () {
      const DevioLPLock = await hre.ethers.getContractFactory('DevioLPLock');
      await expectRevert(
        DevioLPLock.deploy(await lpToken.getAddress(), beneficiary.address, 1n)
      );
    });
  });

  describe('deposit', function () {
    it('should accept LP tokens via deposit()', async function () {
      await lpToken.mint(owner.address, LOCK_AMOUNT);
      await lpToken.approve(await lpLock.getAddress(), LOCK_AMOUNT);
      await lpLock.deposit(LOCK_AMOUNT);
      expect(await lpLock.lockedBalance()).to.equal(LOCK_AMOUNT);
    });

    it('should emit LPLocked event on deposit', async function () {
      await lpToken.mint(owner.address, LOCK_AMOUNT);
      await lpToken.approve(await lpLock.getAddress(), LOCK_AMOUNT);
      const tx = await lpLock.deposit(LOCK_AMOUNT);
      const events = await getEvents(tx, lpLock, 'LPLocked');
      expect(events.length).to.equal(1);
      expect(events[0].args[2]).to.equal(LOCK_AMOUNT);
    });
  });

  describe('withdraw', function () {
    beforeEach(async function () {
      await lpToken.mint(owner.address, LOCK_AMOUNT);
      await lpToken.approve(await lpLock.getAddress(), LOCK_AMOUNT);
      await lpLock.deposit(LOCK_AMOUNT);
    });

    it('should reject withdrawal before unlock time', async function () {
      await expectRevert(lpLock.connect(beneficiary).withdraw());
    });

    it('should reject withdrawal from non-beneficiary', async function () {
      await increaseTime(LOCK_DURATION + 1);
      await expectRevert(lpLock.connect(owner).withdraw());
    });

    it('should allow beneficiary to withdraw after unlock', async function () {
      await increaseTime(LOCK_DURATION + 1);
      const balBefore = await lpToken.balanceOf(beneficiary.address);
      await lpLock.connect(beneficiary).withdraw();
      const balAfter = await lpToken.balanceOf(beneficiary.address);
      expect(balAfter - balBefore).to.equal(LOCK_AMOUNT);
    });

    it('should emit LPWithdrawn event', async function () {
      await increaseTime(LOCK_DURATION + 1);
      const tx = await lpLock.connect(beneficiary).withdraw();
      const events = await getEvents(tx, lpLock, 'LPWithdrawn');
      expect(events.length).to.equal(1);
      expect(events[0].args[2]).to.equal(LOCK_AMOUNT);
    });

    it('should report zero time remaining after unlock', async function () {
      await increaseTime(LOCK_DURATION + 1);
      expect(await lpLock.timeRemaining()).to.equal(0n);
    });
  });
});

// ── DevioBadge ───────────────────────────────────────────────────────────────

describe('DevioBadge', function () {
  let badge;
  let owner, minter, recipient;

  beforeEach(async function () {
    [owner, minter, recipient] = await hre.ethers.getSigners();
    const DevioBadge = await hre.ethers.getContractFactory('DevioBadge');
    badge = await DevioBadge.deploy(
      'D0xedDev Badges',
      'BADGE',
      100,              // maxSupply
      0n,               // mintPrice (free)
      'ipfs://Qm...'    // collectionURI
    );
    await badge.waitForDeployment();
  });

  describe('Deployment', function () {
    it('should deploy with correct name and symbol', async function () {
      expect(await badge.name()).to.equal('D0xedDev Badges');
      expect(await badge.symbol()).to.equal('BADGE');
    });

    it('should set maxSupply correctly', async function () {
      expect(await badge.maxSupply()).to.equal(100n);
    });

    it('should start with minting enabled', async function () {
      expect(await badge.mintingEnabled()).to.be.true;
    });

    it('should set owner as authorized minter', async function () {
      expect(await badge.authorizedMinters(owner.address)).to.be.true;
    });
  });

  describe('mintBadge', function () {
    it('should mint a badge and return token ID', async function () {
      const tx = await badge.mintBadge(recipient.address, 'ipfs://token1');
      const events = await getEvents(tx, badge, 'BadgeMinted');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(recipient.address);
      expect(events[0].args[1]).to.equal(0n); // first token ID
    });

    it('should increment totalMinted', async function () {
      await badge.mintBadge(recipient.address, 'ipfs://1');
      await badge.mintBadge(recipient.address, 'ipfs://2');
      expect(await badge.totalMinted()).to.equal(2n);
    });

    it('should assign correct token URI', async function () {
      await badge.mintBadge(recipient.address, 'ipfs://token-meta');
      expect(await badge.tokenURI(0)).to.equal('ipfs://token-meta');
    });

    it('should reject minting from unauthorized address', async function () {
      await expectRevert(badge.connect(minter).mintBadge(recipient.address, 'ipfs://1'));
    });

    it('should reject minting when disabled', async function () {
      await badge.setMintingEnabled(false);
      await expectRevert(badge.mintBadge(recipient.address, 'ipfs://1'));
    });

    it('should reject minting beyond maxSupply', async function () {
      const DevioBadge = await hre.ethers.getContractFactory('DevioBadge');
      const smallBadge = await DevioBadge.deploy('S', 'S', 1, 0n, 'ipfs://');
      await smallBadge.waitForDeployment();
      await smallBadge.mintBadge(recipient.address, 'ipfs://1');
      await expectRevert(smallBadge.mintBadge(recipient.address, 'ipfs://2'));
    });
  });

  describe('batchMint', function () {
    it('should batch mint badges to multiple recipients', async function () {
      const recipients = [recipient.address, minter.address, owner.address];
      const uris = ['ipfs://a', 'ipfs://b', 'ipfs://c'];
      const tx = await badge.batchMint(recipients, uris);
      const events = await getEvents(tx, badge, 'BatchMinted');
      expect(events.length).to.equal(1);
      expect(events[0].args[1]).to.equal(3n); // count
      expect(await badge.totalMinted()).to.equal(3n);
    });

    it('should reject batch mint with mismatched arrays', async function () {
      await expectRevert(badge.batchMint([recipient.address], ['ipfs://a', 'ipfs://b']));
    });

    it('should reject batch mint from unauthorized address', async function () {
      await expectRevert(
        badge.connect(minter).batchMint([recipient.address], ['ipfs://a'])
      );
    });
  });

  describe('setAuthorizedMinter', function () {
    it('should authorize a new minter', async function () {
      await badge.setAuthorizedMinter(minter.address, true);
      expect(await badge.authorizedMinters(minter.address)).to.be.true;
    });

    it('should allow authorized minter to mint', async function () {
      await badge.setAuthorizedMinter(minter.address, true);
      await badge.connect(minter).mintBadge(recipient.address, 'ipfs://1');
      expect(await badge.totalMinted()).to.equal(1n);
    });

    it('should reject setAuthorizedMinter from non-owner', async function () {
      await expectRevert(badge.connect(minter).setAuthorizedMinter(minter.address, true));
    });
  });

  describe('tokensByOwner', function () {
    it('should return token IDs owned by an address', async function () {
      await badge.mintBadge(recipient.address, 'ipfs://1');
      await badge.mintBadge(recipient.address, 'ipfs://2');
      const tokens = await badge.tokensByOwner(recipient.address);
      expect(tokens.length).to.equal(2);
    });
  });
});

// ── DevioRiskManager ─────────────────────────────────────────────────────────

describe('DevioRiskManager', function () {
  let rm;
  let owner, caller, user;

  const DAILY_LIMIT = hre.ethers.parseEther('10000');
  const USER_LIMIT  = hre.ethers.parseEther('1000');

  beforeEach(async function () {
    [owner, caller, user] = await hre.ethers.getSigners();
    const DevioRiskManager = await hre.ethers.getContractFactory('DevioRiskManager');
    rm = await DevioRiskManager.deploy(DAILY_LIMIT, USER_LIMIT);
    await rm.waitForDeployment();
    // Authorize `caller` to call checkAndRecord
    await rm.setAuthorizedCaller(caller.address, true);
  });

  describe('Deployment', function () {
    it('should set initial limits', async function () {
      expect(await rm.dailyVolumeLimit()).to.equal(DAILY_LIMIT);
      expect(await rm.perUserDailyLimit()).to.equal(USER_LIMIT);
    });

    it('should start unpaused', async function () {
      expect(await rm.emergencyPaused()).to.be.false;
    });
  });

  describe('checkAndRecord', function () {
    it('should allow transaction within limits', async function () {
      const allowed = await rm.connect(caller).checkAndRecord.staticCall(user.address, hre.ethers.parseEther('100'));
      expect(allowed).to.be.true;
    });

    it('should record volume after call', async function () {
      const amount = hre.ethers.parseEther('100');
      await rm.connect(caller).checkAndRecord(user.address, amount);
      expect(await rm.userDayVolume(user.address)).to.equal(amount);
    });

    it('should emit VolumeRecorded event', async function () {
      const amount = hre.ethers.parseEther('100');
      const tx = await rm.connect(caller).checkAndRecord(user.address, amount);
      const events = await getEvents(tx, rm, 'VolumeRecorded');
      expect(events.length).to.equal(1);
    });

    it('should block transaction exceeding per-user limit', async function () {
      const overLimit = USER_LIMIT + 1n;
      const allowed = await rm.connect(caller).checkAndRecord.staticCall(user.address, overLimit);
      expect(allowed).to.be.false;
    });

    it('should block transaction exceeding global daily limit', async function () {
      const overLimit = DAILY_LIMIT + 1n;
      const allowed = await rm.connect(caller).checkAndRecord.staticCall(user.address, overLimit);
      expect(allowed).to.be.false;
    });

    it('should reject checkAndRecord from unauthorized caller', async function () {
      await expectRevert(rm.checkAndRecord(user.address, 100n));
    });

    it('should reject checkAndRecord when emergency paused', async function () {
      await rm.triggerEmergencyPause();
      await expectRevert(rm.connect(caller).checkAndRecord(user.address, 100n));
    });
  });

  describe('Admin', function () {
    it('should update daily volume limit', async function () {
      const newLimit = hre.ethers.parseEther('50000');
      const tx = await rm.setDailyVolumeLimit(newLimit);
      const events = await getEvents(tx, rm, 'DailyLimitUpdated');
      expect(events.length).to.equal(1);
      expect(await rm.dailyVolumeLimit()).to.equal(newLimit);
    });

    it('should update per-user daily limit', async function () {
      const newLimit = hre.ethers.parseEther('5000');
      const tx = await rm.setPerUserDailyLimit(newLimit);
      const events = await getEvents(tx, rm, 'PerUserLimitUpdated');
      expect(events.length).to.equal(1);
      expect(await rm.perUserDailyLimit()).to.equal(newLimit);
    });

    it('should trigger emergency pause', async function () {
      await rm.triggerEmergencyPause();
      expect(await rm.emergencyPaused()).to.be.true;
    });

    it('should unpause after emergency pause', async function () {
      await rm.triggerEmergencyPause();
      await rm.unpause();
      expect(await rm.emergencyPaused()).to.be.false;
    });
  });
});

// ── DevioTreasuryManager ──────────────────────────────────────────────────────

describe('DevioTreasuryManager', function () {
  let treasury;
  let owner, multisig, payer;

  beforeEach(async function () {
    [owner, multisig, payer] = await hre.ethers.getSigners();
    const DevioTreasuryManager = await hre.ethers.getContractFactory('DevioTreasuryManager');
    treasury = await DevioTreasuryManager.deploy(multisig.address);
    await treasury.waitForDeployment();
  });

  describe('Deployment', function () {
    it('should store the multisig vault address', async function () {
      expect(await treasury.multisigVault()).to.equal(multisig.address);
    });

    it('should start with zero fees collected', async function () {
      expect(await treasury.totalFeesCollected()).to.equal(0n);
    });

    it('should revert deployment with zero address', async function () {
      const DevioTreasuryManager = await hre.ethers.getContractFactory('DevioTreasuryManager');
      await expectRevert(DevioTreasuryManager.deploy(hre.ethers.ZeroAddress));
    });
  });

  describe('receiveFee', function () {
    it('should accept fees and emit FeeReceived', async function () {
      const amount = hre.ethers.parseEther('1');
      const tx = await treasury.connect(payer).receiveFee('tip', { value: amount });
      const events = await getEvents(tx, treasury, 'FeeReceived');
      expect(events.length).to.equal(1);
      expect(events[0].args[1]).to.equal(amount);
    });

    it('should update totalFeesCollected', async function () {
      const amount = hre.ethers.parseEther('1');
      await treasury.connect(payer).receiveFee('tip', { value: amount });
      expect(await treasury.totalFeesCollected()).to.equal(amount);
    });

    it('should reject zero value fee', async function () {
      await expectRevert(treasury.connect(payer).receiveFee('tip', { value: 0n }));
    });
  });

  describe('receive (plain ETH)', function () {
    it('should accept plain ETH and update totalFeesCollected', async function () {
      const amount = hre.ethers.parseEther('0.5');
      await payer.sendTransaction({ to: await treasury.getAddress(), value: amount });
      expect(await treasury.totalFeesCollected()).to.equal(amount);
    });
  });

  describe('withdraw', function () {
    it('should withdraw ETH to multisig vault', async function () {
      const amount = hre.ethers.parseEther('1');
      await treasury.connect(payer).receiveFee('test', { value: amount });

      const balBefore = await hre.ethers.provider.getBalance(multisig.address);
      await treasury.withdraw(amount);
      const balAfter = await hre.ethers.provider.getBalance(multisig.address);
      expect(balAfter - balBefore).to.equal(amount);
    });

    it('should update totalWithdrawn', async function () {
      const amount = hre.ethers.parseEther('1');
      await treasury.connect(payer).receiveFee('test', { value: amount });
      await treasury.withdraw(amount);
      expect(await treasury.totalWithdrawn()).to.equal(amount);
    });

    it('should reject withdrawal exceeding balance', async function () {
      await expectRevert(treasury.withdraw(hre.ethers.parseEther('100')));
    });

    it('should reject withdrawal from non-owner', async function () {
      await treasury.connect(payer).receiveFee('test', { value: hre.ethers.parseEther('1') });
      await expectRevert(treasury.connect(payer).withdraw(hre.ethers.parseEther('0.5')));
    });
  });

  describe('setDevioMultisigVault', function () {
    it('should update the multisig address', async function () {
      const tx = await treasury.setDevioMultisigVault(payer.address);
      const events = await getEvents(tx, treasury, 'MultisigUpdated');
      expect(events.length).to.equal(1);
      expect(await treasury.multisigVault()).to.equal(payer.address);
    });

    it('should reject zero address', async function () {
      await expectRevert(treasury.setDevioMultisigVault(hre.ethers.ZeroAddress));
    });
  });
});

// ── DevioExecutionGuard ───────────────────────────────────────────────────────

describe('DevioExecutionGuard', function () {
  let guard;
  let owner, caller, sender, target;

  const MAX_AMOUNT   = hre.ethers.parseEther('100');
  const COOLDOWN_SEC = 60; // 60 seconds

  beforeEach(async function () {
    [owner, caller, sender, target] = await hre.ethers.getSigners();
    const DevioExecutionGuard = await hre.ethers.getContractFactory('DevioExecutionGuard');
    guard = await DevioExecutionGuard.deploy(MAX_AMOUNT, COOLDOWN_SEC);
    await guard.waitForDeployment();
    // Authorize caller
    await guard.setAuthorizedCaller(caller.address, true);
  });

  describe('Deployment', function () {
    it('should set maxTransactionAmount', async function () {
      expect(await guard.maxTransactionAmount()).to.equal(MAX_AMOUNT);
    });

    it('should set cooldownSeconds', async function () {
      expect(await guard.cooldownSeconds()).to.equal(BigInt(COOLDOWN_SEC));
    });

    it('should start unpaused', async function () {
      expect(await guard.paused()).to.be.false;
    });
  });

  describe('validate', function () {
    it('should allow a valid transaction', async function () {
      const allowed = await guard.connect(caller).validate.staticCall(
        sender.address, target.address, hre.ethers.parseEther('50')
      );
      expect(allowed).to.be.true;
    });

    it('should block transaction exceeding max amount', async function () {
      const overMax = MAX_AMOUNT + 1n;
      const allowed = await guard.connect(caller).validate.staticCall(
        sender.address, target.address, overMax
      );
      expect(allowed).to.be.false;
    });

    it('should block second transaction within cooldown', async function () {
      await guard.connect(caller).validate(sender.address, target.address, hre.ethers.parseEther('1'));
      const allowed = await guard.connect(caller).validate.staticCall(
        sender.address, target.address, hre.ethers.parseEther('1')
      );
      expect(allowed).to.be.false;
    });

    it('should allow transaction after cooldown expires', async function () {
      await guard.connect(caller).validate(sender.address, target.address, hre.ethers.parseEther('1'));
      await increaseTime(COOLDOWN_SEC + 1);
      const allowed = await guard.connect(caller).validate.staticCall(
        sender.address, target.address, hre.ethers.parseEther('1')
      );
      expect(allowed).to.be.true;
    });
  });

  describe('Admin', function () {
    it('should update maxTransactionAmount', async function () {
      const newMax = hre.ethers.parseEther('500');
      const tx = await guard.setMaxTransactionAmount(newMax);
      const events = await getEvents(tx, guard, 'MaxAmountUpdated');
      expect(events.length).to.equal(1);
      expect(await guard.maxTransactionAmount()).to.equal(newMax);
    });

    it('should update cooldownSeconds', async function () {
      const tx = await guard.setCooldownSeconds(120);
      const events = await getEvents(tx, guard, 'CooldownUpdated');
      expect(events.length).to.equal(1);
      expect(await guard.cooldownSeconds()).to.equal(120n);
    });

    it('should whitelist an address', async function () {
      await guard.setWhitelisted(sender.address, true);
      expect(await guard.whitelisted(sender.address)).to.be.true;
    });

    it('should pause and block validate()', async function () {
      await guard.setPaused(true);
      await expectRevert(
        guard.connect(caller).validate(sender.address, target.address, hre.ethers.parseEther('1'))
      );
    });
  });
});

// ── DevioFallbackHandler ──────────────────────────────────────────────────────

describe('DevioFallbackHandler', function () {
  let handler;
  let owner, treasury, sender;

  beforeEach(async function () {
    [owner, treasury, sender] = await hre.ethers.getSigners();
    const DevioFallbackHandler = await hre.ethers.getContractFactory('DevioFallbackHandler');
    handler = await DevioFallbackHandler.deploy(treasury.address);
    await handler.waitForDeployment();
  });

  describe('Deployment', function () {
    it('should store treasury address', async function () {
      expect(await handler.treasury()).to.equal(treasury.address);
    });

    it('should start with zero totalReceived', async function () {
      expect(await handler.totalReceived()).to.equal(0n);
    });

    it('should revert if treasury is zero address', async function () {
      const DevioFallbackHandler = await hre.ethers.getContractFactory('DevioFallbackHandler');
      await expectRevert(DevioFallbackHandler.deploy(hre.ethers.ZeroAddress));
    });
  });

  describe('receive() and fallback()', function () {
    it('should accept ETH via receive() and update totalReceived', async function () {
      const amount = hre.ethers.parseEther('1');
      await sender.sendTransaction({ to: await handler.getAddress(), value: amount });
      expect(await handler.totalReceived()).to.equal(amount);
    });

    it('should emit FallbackReceived on ETH receipt', async function () {
      const amount = hre.ethers.parseEther('0.5');
      const tx = await sender.sendTransaction({ to: await handler.getAddress(), value: amount });
      const events = await getEvents(tx, handler, 'FallbackReceived');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(sender.address);
      expect(events[0].args[1]).to.equal(amount);
    });
  });

  describe('sweep', function () {
    it('should sweep accumulated ETH to treasury', async function () {
      const amount = hre.ethers.parseEther('2');
      await sender.sendTransaction({ to: await handler.getAddress(), value: amount });

      const balBefore = await hre.ethers.provider.getBalance(treasury.address);
      await handler.sweep();
      const balAfter = await hre.ethers.provider.getBalance(treasury.address);
      expect(balAfter - balBefore).to.equal(amount);
    });

    it('should emit FundsSwept event', async function () {
      const amount = hre.ethers.parseEther('1');
      await sender.sendTransaction({ to: await handler.getAddress(), value: amount });
      const tx = await handler.sweep();
      const events = await getEvents(tx, handler, 'FundsSwept');
      expect(events.length).to.equal(1);
      expect(events[0].args[1]).to.equal(amount);
    });

    it('should revert if nothing to sweep', async function () {
      await expectRevert(handler.sweep());
    });

    it('should reject sweep from non-owner', async function () {
      await sender.sendTransaction({ to: await handler.getAddress(), value: hre.ethers.parseEther('1') });
      await expectRevert(handler.connect(sender).sweep());
    });
  });

  describe('setTreasury', function () {
    it('should update treasury address', async function () {
      const tx = await handler.setTreasury(sender.address);
      const events = await getEvents(tx, handler, 'TreasuryUpdated');
      expect(events.length).to.equal(1);
      expect(await handler.treasury()).to.equal(sender.address);
    });

    it('should reject zero address', async function () {
      await expectRevert(handler.setTreasury(hre.ethers.ZeroAddress));
    });
  });
});

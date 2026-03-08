import { expect } from 'chai';
import hre from 'hardhat';

describe('DevioMultisigVault', function () {
  let vault;
  let owner, signer1, signer2, signer3, nonSigner;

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

  // Helper: get events from a tx receipt
  async function getEvents(tx, contract, eventName) {
    const receipt = await tx.wait();
    const iface = contract.interface;
    return receipt.logs
      .map((log) => { try { return iface.parseLog(log); } catch { return null; } })
      .filter((e) => e && e.name === eventName);
  }

  beforeEach(async function () {
    [owner, signer1, signer2, signer3, nonSigner] = await hre.ethers.getSigners();

    const DevioMultisigVault = await hre.ethers.getContractFactory('DevioMultisigVault');
    // 2-of-3 multisig
    vault = await DevioMultisigVault.deploy(
      [owner.address, signer1.address, signer2.address],
      2
    );
    await vault.waitForDeployment();
  });

  // ── Deployment ─────────────────────────────────────────────────────

  describe('Deployment', function () {
    it('should initialise with correct signers', async function () {
      const signers = await vault.getSigners();
      expect(signers).to.include(owner.address);
      expect(signers).to.include(signer1.address);
      expect(signers).to.include(signer2.address);
      expect(signers.length).to.equal(3);
    });

    it('should set the correct threshold', async function () {
      expect(await vault.threshold()).to.equal(2n);
    });

    it('should mark initial signers in isSigner mapping', async function () {
      expect(await vault.isSigner(owner.address)).to.be.true;
      expect(await vault.isSigner(signer1.address)).to.be.true;
      expect(await vault.isSigner(signer2.address)).to.be.true;
    });

    it('should not mark non-signers in isSigner mapping', async function () {
      expect(await vault.isSigner(nonSigner.address)).to.be.false;
    });

    it('should start with zero transactions', async function () {
      expect(await vault.getTransactionCount()).to.equal(0n);
    });

    it('should revert if threshold exceeds number of signers', async function () {
      const DevioMultisigVault = await hre.ethers.getContractFactory('DevioMultisigVault');
      await expectRevert(
        DevioMultisigVault.deploy([owner.address, signer1.address], 3)
      );
    });

    it('should revert if threshold is zero', async function () {
      const DevioMultisigVault = await hre.ethers.getContractFactory('DevioMultisigVault');
      await expectRevert(
        DevioMultisigVault.deploy([owner.address], 0)
      );
    });

    it('should revert if a signer address is zero', async function () {
      const DevioMultisigVault = await hre.ethers.getContractFactory('DevioMultisigVault');
      await expectRevert(
        DevioMultisigVault.deploy([hre.ethers.ZeroAddress], 1)
      );
    });

    it('should revert if duplicate signers are provided', async function () {
      const DevioMultisigVault = await hre.ethers.getContractFactory('DevioMultisigVault');
      await expectRevert(
        DevioMultisigVault.deploy([owner.address, owner.address], 1)
      );
    });
  });

  // ── ETH Deposit ─────────────────────────────────────────────────────

  describe('Deposit', function () {
    it('should accept ETH via receive()', async function () {
      const amount = hre.ethers.parseEther('1');
      await owner.sendTransaction({ to: await vault.getAddress(), value: amount });
      const balance = await hre.ethers.provider.getBalance(await vault.getAddress());
      expect(balance).to.equal(amount);
    });

    it('should emit Deposit event', async function () {
      const amount = hre.ethers.parseEther('1');
      const tx = await owner.sendTransaction({ to: await vault.getAddress(), value: amount });
      const events = await getEvents(tx, vault, 'Deposit');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(owner.address);
      expect(events[0].args[1]).to.equal(amount);
    });
  });

  // ── submitTransaction ───────────────────────────────────────────────

  describe('submitTransaction', function () {
    it('should submit a transaction and emit TransactionSubmitted', async function () {
      const tx = await vault.connect(owner).submitTransaction(signer3.address, 0n, '0x');
      const events = await getEvents(tx, vault, 'TransactionSubmitted');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(0n); // txId
      expect(events[0].args[1]).to.equal(signer3.address);
      expect(events[0].args[2]).to.equal(0n);
    });

    it('should increment transaction count', async function () {
      await vault.connect(owner).submitTransaction(signer3.address, 0n, '0x');
      expect(await vault.getTransactionCount()).to.equal(1n);
    });

    it('should store transaction details', async function () {
      await vault.connect(owner).submitTransaction(signer3.address, 0n, '0xdeadbeef');
      const [to, amount, data, executed, approvalCount] = await vault.getTransaction(0);
      expect(to).to.equal(signer3.address);
      expect(amount).to.equal(0n);
      expect(executed).to.be.false;
      expect(approvalCount).to.equal(0n);
    });

    it('should reject submitTransaction from non-signer', async function () {
      await expectRevert(
        vault.connect(nonSigner).submitTransaction(signer3.address, 0n, '0x')
      );
    });
  });

  // ── approve ─────────────────────────────────────────────────────────

  describe('approve', function () {
    beforeEach(async function () {
      await vault.connect(owner).submitTransaction(signer3.address, 0n, '0x');
    });

    it('should approve a transaction and emit TransactionApproved', async function () {
      const tx = await vault.connect(owner).approve(0);
      const events = await getEvents(tx, vault, 'TransactionApproved');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(0n);
      expect(events[0].args[1]).to.equal(owner.address);
    });

    it('should increment approval count', async function () {
      await vault.connect(owner).approve(0);
      const [, , , , approvalCount] = await vault.getTransaction(0);
      expect(approvalCount).to.equal(1n);
    });

    it('should allow multiple signers to approve', async function () {
      await vault.connect(owner).approve(0);
      await vault.connect(signer1).approve(0);
      const [, , , , approvalCount] = await vault.getTransaction(0);
      expect(approvalCount).to.equal(2n);
    });

    it('should reject double approval by same signer', async function () {
      await vault.connect(owner).approve(0);
      await expectRevert(vault.connect(owner).approve(0));
    });

    it('should reject approval from non-signer', async function () {
      await expectRevert(vault.connect(nonSigner).approve(0));
    });

    it('should revert on non-existent transaction', async function () {
      await expectRevert(vault.connect(owner).approve(99));
    });
  });

  // ── revoke ──────────────────────────────────────────────────────────

  describe('revoke', function () {
    beforeEach(async function () {
      await vault.connect(owner).submitTransaction(signer3.address, 0n, '0x');
      await vault.connect(owner).approve(0);
    });

    it('should revoke an approval and emit TransactionRevoked', async function () {
      const tx = await vault.connect(owner).revoke(0);
      const events = await getEvents(tx, vault, 'TransactionRevoked');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(0n);
      expect(events[0].args[1]).to.equal(owner.address);
    });

    it('should decrement approval count after revoke', async function () {
      await vault.connect(signer1).approve(0);
      await vault.connect(owner).revoke(0);
      const [, , , , approvalCount] = await vault.getTransaction(0);
      expect(approvalCount).to.equal(1n);
    });

    it('should reject revoke if signer has not approved', async function () {
      await expectRevert(vault.connect(signer1).revoke(0));
    });

    it('should reject revoke from non-signer', async function () {
      await expectRevert(vault.connect(nonSigner).revoke(0));
    });
  });

  // ── execute ─────────────────────────────────────────────────────────

  describe('execute', function () {
    let recipient;

    beforeEach(async function () {
      recipient = signer3;
      // Fund the vault with ETH
      await owner.sendTransaction({
        to: await vault.getAddress(),
        value: hre.ethers.parseEther('2')
      });
      // Submit and approve a 1 ETH transfer
      await vault.connect(owner).submitTransaction(
        recipient.address,
        hre.ethers.parseEther('1'),
        '0x'
      );
      await vault.connect(owner).approve(0);
      await vault.connect(signer1).approve(0);
    });

    it('should execute a transaction with sufficient approvals', async function () {
      const balBefore = await hre.ethers.provider.getBalance(recipient.address);
      await vault.connect(owner).execute(0);
      const balAfter = await hre.ethers.provider.getBalance(recipient.address);
      expect(balAfter - balBefore).to.equal(hre.ethers.parseEther('1'));
    });

    it('should mark the transaction as executed', async function () {
      await vault.connect(owner).execute(0);
      const [, , , executed] = await vault.getTransaction(0);
      expect(executed).to.be.true;
    });

    it('should emit TransactionExecuted', async function () {
      const tx = await vault.connect(owner).execute(0);
      const events = await getEvents(tx, vault, 'TransactionExecuted');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(0n);
    });

    it('should revert if threshold not met', async function () {
      // Only 1 approval — below threshold of 2
      await vault.connect(owner).submitTransaction(recipient.address, 0n, '0x');
      await vault.connect(owner).approve(1);
      await expectRevert(vault.connect(owner).execute(1));
    });

    it('should revert on double execution', async function () {
      await vault.connect(owner).execute(0);
      await expectRevert(vault.connect(owner).execute(0));
    });

    it('should reject execution from non-signer', async function () {
      await expectRevert(vault.connect(nonSigner).execute(0));
    });
  });

  // ── Signer management (via onlySelf) ────────────────────────────────

  describe('Signer management', function () {
    // Encode a call to addSigner(signer3.address)
    async function encodeAddSigner(addr) {
      return vault.interface.encodeFunctionData('addSigner', [addr]);
    }
    async function encodeRemoveSigner(addr) {
      return vault.interface.encodeFunctionData('removeSigner', [addr]);
    }
    async function encodeChangeThreshold(n) {
      return vault.interface.encodeFunctionData('changeThreshold', [n]);
    }

    it('should add a signer via multisig transaction', async function () {
      const data = await encodeAddSigner(signer3.address);
      await vault.connect(owner).submitTransaction(await vault.getAddress(), 0n, data);
      await vault.connect(owner).approve(0);
      await vault.connect(signer1).approve(0);
      await vault.connect(owner).execute(0);
      expect(await vault.isSigner(signer3.address)).to.be.true;
    });

    it('should emit SignerAdded after adding signer', async function () {
      const data = await encodeAddSigner(signer3.address);
      await vault.connect(owner).submitTransaction(await vault.getAddress(), 0n, data);
      await vault.connect(owner).approve(0);
      await vault.connect(signer1).approve(0);
      const tx = await vault.connect(owner).execute(0);
      const events = await getEvents(tx, vault, 'SignerAdded');
      expect(events.length).to.equal(1);
      expect(events[0].args[0]).to.equal(signer3.address);
    });

    it('should reject direct call to addSigner (not via multisig)', async function () {
      await expectRevert(vault.connect(owner).addSigner(signer3.address));
    });

    it('should remove a signer via multisig transaction', async function () {
      // First add a 4th signer so removing signer2 still satisfies threshold (2-of-3)
      const addData = await encodeAddSigner(signer3.address);
      await vault.connect(owner).submitTransaction(await vault.getAddress(), 0n, addData);
      await vault.connect(owner).approve(0);
      await vault.connect(signer1).approve(0);
      await vault.connect(owner).execute(0);

      const removeData = await encodeRemoveSigner(signer2.address);
      await vault.connect(owner).submitTransaction(await vault.getAddress(), 0n, removeData);
      await vault.connect(owner).approve(1);
      await vault.connect(signer1).approve(1);
      await vault.connect(owner).execute(1);

      expect(await vault.isSigner(signer2.address)).to.be.false;
    });

    it('should change threshold via multisig transaction', async function () {
      const data = await encodeChangeThreshold(3);
      await vault.connect(owner).submitTransaction(await vault.getAddress(), 0n, data);
      await vault.connect(owner).approve(0);
      await vault.connect(signer1).approve(0);
      await vault.connect(owner).execute(0);
      expect(await vault.threshold()).to.equal(3n);
    });

    it('should reject direct call to removeSigner (not via multisig)', async function () {
      await expectRevert(vault.connect(owner).removeSigner(signer2.address));
    });

    it('should reject direct call to changeThreshold (not via multisig)', async function () {
      await expectRevert(vault.connect(owner).changeThreshold(1));
    });
  });

  // ── Views ───────────────────────────────────────────────────────────

  describe('Views', function () {
    it('getSigners() returns the signer array', async function () {
      const signers = await vault.getSigners();
      expect(signers.length).to.equal(3);
    });

    it('getTransaction() reverts for out-of-bounds txId', async function () {
      await expectRevert(vault.getTransaction(0));
    });
  });
});

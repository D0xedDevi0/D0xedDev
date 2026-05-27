import assert from 'node:assert/strict';
import {
  buildBaseReadOnlyRpcRequest,
  createBaseReadOnlyRpcClient,
} from '../skills/social-engine/scripts/base-rpc-readonly.js';
import {
  buildBaseOnchainProposalReceipt,
} from '../skills/social-engine/scripts/base-mcp-decision-receipts.js';

async function main() {
  const wallet = '0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e';

  const balanceRequest = buildBaseReadOnlyRpcRequest({
    method: 'eth_getBalance',
    params: [wallet, 'latest'],
    wallet,
    summary: 'Read native BASE balance only.',
  });
  assert.equal(balanceRequest.chain, 'base');
  assert.equal(balanceRequest.method, 'eth_getBalance');
  assert.equal(balanceRequest.sideEffects.onchainWrite, false);
  assert.equal(balanceRequest.sideEffects.privateKeyCustody, false);
  assert.equal(balanceRequest.sideEffects.autonomousExecution, false);
  assert.equal(balanceRequest.receipt.actionKind, 'read_wallet');
  assert.equal(balanceRequest.receipt.sideEffects.requiresBaseAccountApproval, false);

  assert.throws(
    () => buildBaseReadOnlyRpcRequest({ method: 'eth_sendRawTransaction', params: ['0xdeadbeef'] }),
    /read-only Base RPC layer rejects/i,
  );

  const calls: Array<{ method: string; body: string }> = [];
  const client = createBaseReadOnlyRpcClient({
    rpcUrl: 'https://example.invalid/rpc?token=must-not-leak',
    fetchImpl: async (_url, init) => {
      calls.push({ method: String(init?.method), body: String(init?.body) });
      return {
        ok: true,
        json: async () => ({ jsonrpc: '2.0', id: 1, result: '0x2105' }),
      };
    },
  });
  const chainId = await client.callReadOnly({ method: 'eth_chainId', params: [] });
  assert.equal(chainId.result, '0x2105');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'POST');
  assert(!calls[0].body.includes('must-not-leak'));

  const blockedProposal = buildBaseOnchainProposalReceipt({
    actionKind: 'prepare_transfer',
    summary: 'Prepare transfer review URL code=must_not_leak_1234567890 token=also-secret',
    wallet,
    target: '0x000000000000000000000000000000000000dEaD',
    amount: '0.01',
    token: 'ETH',
    transaction: {
      to: '0x000000000000000000000000000000000000dEaD',
      value: '0x2386f26fc10000',
      data: '0x',
      chainId: 8453,
    },
    riskNotes: ['Scam screen must pass before any signing URL is shown. Bearer never-print-me'],
  });
  assert.equal(blockedProposal.sideEffects.onchainWrite, true);
  assert.equal(blockedProposal.sideEffects.requiresBaseAccountApproval, true);
  assert.equal(blockedProposal.sideEffects.privateKeyCustody, false);
  assert.equal(blockedProposal.sideEffects.autonomousExecution, false);
  assert.equal(blockedProposal.approvalPresentation.status, 'blocked');
  assert.match(blockedProposal.approvalPresentation.reason, /APPROVE EXECUTION/);
  assert.equal(blockedProposal.transaction?.dataPreview, '0x');
  assert(!JSON.stringify(blockedProposal).includes('must_not_leak'));
  assert(!JSON.stringify(blockedProposal).includes('also-secret'));
  assert(!JSON.stringify(blockedProposal).includes('never-print-me'));

  const readyProposal = buildBaseOnchainProposalReceipt({
    actionKind: 'prepare_transfer',
    summary: 'Prepare approved transfer for manual review.',
    wallet,
    target: '0x000000000000000000000000000000000000dEaD',
    amount: '0.01',
    token: 'ETH',
    transaction: {
      to: '0x000000000000000000000000000000000000dEaD',
      value: '0x2386f26fc10000',
      data: '0x1234567890abcdef1234567890abcdef1234567890abcdef',
      chainId: 8453,
    },
    riskLevel: 'low',
    scamScreenStatus: 'passed',
    approvalPhrase: 'APPROVE EXECUTION',
  });
  assert.equal(readyProposal.approvalPresentation.status, 'ready_for_user_review');
  assert.equal(readyProposal.transaction?.dataBytes, 24);
  assert.equal(readyProposal.transaction?.dataPreview, '0x1234567890abcdef…90abcdef');

  console.log('base rpc readonly and proposal receipt checks passed');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

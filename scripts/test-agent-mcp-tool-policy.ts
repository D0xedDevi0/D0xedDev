import assert from 'node:assert/strict';
import {
  buildAgentMcpToolPolicy,
  classifyAgentMcpToolRequest,
  type AgentMcpToolRequest,
} from '../skills/social-engine/scripts/agent-mcp-tool-policy.js';

function assertBlocked(
  request: AgentMcpToolRequest,
  expectedReason: RegExp,
  expectedApprovalPhrase: 'APPROVE EXECUTION' | null = null,
) {
  const decision = classifyAgentMcpToolRequest(request);
  assert.equal(decision.allowed, false);
  assert.match(decision.reason, expectedReason);
  assert.equal(decision.requiresApprovalPhrase, expectedApprovalPhrase);
  assert.equal(decision.sideEffects.autonomousWalletExecution, false);
  assert.equal(decision.sideEffects.secretMaterialCustody, false);
}

function main() {
  const policy = buildAgentMcpToolPolicy();

  assert.deepEqual(policy.providerRoles.baseMcp, [
    'base-account-oauth',
    'base-wallet-read',
    'base-account-user-approval',
    'base-identity',
  ]);
  assert.deepEqual(policy.providerRoles.coinbaseCdp, [
    'cdp-project-wallet-infra',
    'managed-accounts',
    'smart-accounts',
    'token-balances',
    'webhooks',
    'x402',
  ]);
  assert(policy.bridgeTools.includes('repo.inspect'));
  assert(policy.bridgeTools.includes('social.draft_post'));
  assert(policy.bridgeTools.includes('wallet.propose_transaction'));
  assert(policy.bridgeTools.includes('coinbase.create_smart_account'));
  assert(!policy.bridgeTools.includes('wallet.sign_private_key'));

  const readDecision = classifyAgentMcpToolRequest({
    provider: 'base-mcp',
    tool: 'wallet.read_balance',
    action: 'read',
    subject: '0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e',
  });
  assert.equal(readDecision.allowed, true);
  assert.equal(readDecision.tier, 'read_only');
  assert.equal(readDecision.requiresApprovalPhrase, null);
  assert.equal(readDecision.sideEffects.onchainWrite, false);
  assert.equal(readDecision.sideEffects.autonomousWalletExecution, false);
  assert.equal(readDecision.sideEffects.secretMaterialCustody, false);

  const socialDecision = classifyAgentMcpToolRequest({
    provider: 'd0xeddev-bridge',
    tool: 'social.queue_post',
    action: 'routine_write',
    subject: 'scheduled GmBM post',
    approvalScope: 'scheduled-routine-post',
  });
  assert.equal(socialDecision.allowed, true);
  assert.equal(socialDecision.tier, 'routine_write');
  assert.equal(socialDecision.requiresApprovalPhrase, null);
  assert.equal(socialDecision.sideEffects.publicPost, true);
  assert.equal(socialDecision.sideEffects.onchainWrite, false);

  const proposalDecision = classifyAgentMcpToolRequest({
    provider: 'coinbase-cdp',
    tool: 'wallet.propose_transaction',
    action: 'wallet_proposal',
    subject: 'tip a Base builder 1 USDC',
    scamScreenStatus: 'passed',
    approvalPhrase: 'APPROVE EXECUTION',
  });
  assert.equal(proposalDecision.allowed, true);
  assert.equal(proposalDecision.tier, 'wallet_proposal');
  assert.equal(proposalDecision.requiresApprovalPhrase, 'APPROVE EXECUTION');
  assert.equal(proposalDecision.sideEffects.onchainWrite, true);
  assert.equal(proposalDecision.sideEffects.walletProposalOnly, true);
  assert.equal(proposalDecision.sideEffects.autonomousWalletExecution, false);

  assertBlocked({
    provider: 'coinbase-cdp',
    tool: 'wallet.transfer',
    action: 'wallet_execute',
    subject: 'send funds without approval',
    approvalPhrase: 'APPROVED',
    scamScreenStatus: 'passed',
  }, /Wallet execution is never autonomous/);

  assertBlocked({
    provider: 'base-mcp',
    tool: 'wallet.propose_transaction',
    action: 'wallet_proposal',
    subject: 'prepare swap before scam screen',
    approvalPhrase: 'APPROVE EXECUTION',
    scamScreenStatus: 'needs_review',
  }, /scam screen/, 'APPROVE EXECUTION');

  assertBlocked({
    provider: 'd0xeddev-bridge',
    tool: 'wallet.sign_private_key',
    action: 'wallet_execute',
    subject: 'export or sign with private key',
    approvalPhrase: 'APPROVE EXECUTION',
    scamScreenStatus: 'passed',
  }, /private key/);

  assertBlocked({
    provider: 'coinbase-cdp',
    tool: 'wallet.transfer',
    action: 'wallet_proposal',
    subject: 'wrong proposal tool shape',
    approvalPhrase: 'APPROVE EXECUTION',
    scamScreenStatus: 'passed',
  }, /proposal tools/, 'APPROVE EXECUTION');

  assertBlocked({
    provider: 'coinbase-cdp',
    tool: 'wallet.transfer',
    action: 'read',
    subject: 'spoofed read classification',
  }, /read-only classification is limited/);

  assertBlocked({
    provider: 'd0xeddev-bridge',
    tool: 'wallet.transfer',
    action: 'routine_write',
    approvalScope: 'scheduled-routine-post',
    subject: 'spoofed social routine write',
  }, /routine writes must be social\.\* tools/);

  const sanitized = classifyAgentMcpToolRequest({
    provider: 'base-mcp',
    tool: 'wallet.read_balance?token=super-secret&code=oauth-code',
    action: 'read',
    subject: 'callback code=leaky-secret-token state=leaky-state-token',
  });
  assert(!JSON.stringify(sanitized).includes('super-secret'));
  assert(!JSON.stringify(sanitized).includes('oauth-code'));
  assert(!JSON.stringify(sanitized).includes('leaky-secret-token'));
  assert(!JSON.stringify(sanitized).includes('leaky-state-token'));

  console.log('agent mcp tool policy checks passed');
}

main();

import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import {
  appendBaseMcpDecisionReceipt,
  buildBaseMcpDecisionReceipt,
  redactBaseMcpReceiptText,
} from '../skills/social-engine/scripts/base-mcp-decision-receipts.js';

async function main() {
  const readReceipt = buildBaseMcpDecisionReceipt({
    actionKind: 'read_portfolio',
    summary: 'Read Base Account portfolio balances only.',
    wallet: '0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e',
    mcpTool: 'mcp_base_mcp_get_portfolio',
    operator: 'D0xedDev',
  });
  assert.equal(readReceipt.sideEffects.onchainWrite, false);
  assert.equal(readReceipt.sideEffects.privateKeyCustody, false);
  assert.equal(readReceipt.sideEffects.autonomousExecution, false);
  assert.equal(readReceipt.sideEffects.requiresBaseAccountApproval, false);
  assert.equal(readReceipt.safety.riskLevel, 'low');

  const writeReceipt = buildBaseMcpDecisionReceipt({
    actionKind: 'prepare_swap',
    summary: 'Prepare a Base swap approval URL with code=secret_code_that_must_not_leak and token=supersecret.',
    wallet: '0xB39E7b3fF1Fa1E18A2235494A0115e84ECEF999e',
    target: 'Uniswap on Base',
    amount: '1',
    token: 'USDC',
    mcpTool: 'mcp_base_mcp_prepare_swap',
    riskNotes: ['Must pass scam screen before approval URL is presented. Bearer should-not-leak'],
    operator: 'D0xedDev',
  });
  assert.equal(writeReceipt.sideEffects.onchainWrite, true);
  assert.equal(writeReceipt.sideEffects.requiresBaseAccountApproval, true);
  assert.equal(writeReceipt.sideEffects.privateKeyCustody, false);
  assert.equal(writeReceipt.sideEffects.autonomousExecution, false);
  assert.equal(writeReceipt.review.approvalPhraseRequired, 'APPROVE EXECUTION');
  assert.equal(writeReceipt.safety.scamScreenStatus, 'needs_review');
  assert(!JSON.stringify(writeReceipt).includes('secret_code_that_must_not_leak'));
  assert(!JSON.stringify(writeReceipt).includes('supersecret'));
  assert(!JSON.stringify(writeReceipt).includes('should-not-leak'));

  assert.equal(redactBaseMcpReceiptText('Authorization: Bearer abcdefghijklmnop'), 'Authorization: [REDACTED]');

  const dir = await mkdtemp(join(tmpdir(), 'base-mcp-receipts-'));
  const receiptsPath = join(dir, 'receipts.json');
  await appendBaseMcpDecisionReceipt(receiptsPath, readReceipt);
  await appendBaseMcpDecisionReceipt(receiptsPath, writeReceipt);
  const persisted = JSON.parse(await readFile(receiptsPath, 'utf8'));
  assert.equal(persisted.length, 2);
  assert.equal(persisted[0].id, writeReceipt.id);
  assert.equal(persisted[1].id, readReceipt.id);
  await rm(dir, { recursive: true, force: true });
  console.log('base mcp receipt checks passed');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

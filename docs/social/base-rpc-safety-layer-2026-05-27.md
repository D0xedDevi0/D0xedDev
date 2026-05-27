# Base RPC safety layer

Status: source-level safety scaffolding. Base MCP OAuth is intentionally separate and can be retried from a laptop browser later.

## Purpose

This layer lets D0xedDev continue Base-native work without waiting on Coinbase/Base Account OAuth:

1. Read-only Base JSON-RPC checks.
2. Receipt-gated transaction proposals for later wallet review.

No private keys are read, copied, moved, exported, or stored by this layer.

## Read-only RPC contract

Source: `skills/social-engine/scripts/base-rpc-readonly.ts`

Allowed methods are limited to read-only JSON-RPC methods, including:

- `eth_chainId`
- `eth_blockNumber`
- `eth_getBalance`
- `eth_getTransactionCount`
- `eth_getCode`
- `eth_call`
- `eth_getLogs`
- `eth_getBlockByNumber`
- `eth_getTransactionByHash`
- `eth_getTransactionReceipt`

Rejected examples:

- `eth_sendRawTransaction`
- wallet signing methods
- transaction submission methods

Every read-only request carries a `base_mcp_decision_receipt` with:

- `onchainWrite: false`
- `privateKeyCustody: false`
- `autonomousExecution: false`
- `requiresBaseAccountApproval: false`

## Proposal receipt contract

Source: `skills/social-engine/scripts/base-mcp-decision-receipts.ts`

Write-capable actions remain proposal-only:

- transfer prep
- swap prep
- x402 payment prep
- protocol interaction prep

Proposal receipts enforce:

- `onchainWrite: true`
- `requiresBaseAccountApproval: true`
- `privateKeyCustody: false`
- `autonomousExecution: false`
- blocked presentation unless scam screen passes and the operator supplies `APPROVE EXECUTION`

Even when a proposal becomes `ready_for_user_review`, the helper does not sign or submit. It only marks that a manually reviewed wallet flow may be presented.

## Redaction

Receipts redact OAuth/session/secret markers such as:

- `Bearer ...`
- `token=...`
- `key=...`
- `secret=...`
- `password=...`
- `code=...`
- `state=...`

Runtime receipt JSON should remain local audit data and not be committed unless intentionally adding fixtures.

## Verification

```bash
npx tsx scripts/test-base-rpc-readonly-and-proposals.ts
npx tsx scripts/test-base-mcp-decision-receipts.ts
npx tsc --noEmit --target es2022 --module esnext --moduleResolution bundler --esModuleInterop --skipLibCheck \
  scripts/test-base-rpc-readonly-and-proposals.ts \
  scripts/test-base-mcp-decision-receipts.ts \
  skills/social-engine/scripts/base-rpc-readonly.ts \
  skills/social-engine/scripts/base-mcp-decision-receipts.ts
```

export type AgentMcpProvider = 'base-mcp' | 'coinbase-cdp' | 'd0xeddev-bridge';
export type AgentMcpAction = 'read' | 'routine_write' | 'wallet_proposal' | 'wallet_execute';
export type AgentMcpTier = 'read_only' | 'routine_write' | 'wallet_proposal' | 'blocked';
export type ScamScreenStatus = 'not_run' | 'passed' | 'needs_review' | 'blocked';

export interface AgentMcpToolPolicy {
  providerRoles: {
    baseMcp: string[];
    coinbaseCdp: string[];
    d0xeddevBridge: string[];
  };
  bridgeTools: string[];
  invariants: string[];
}

export interface AgentMcpToolRequest {
  provider: AgentMcpProvider;
  tool: string;
  action: AgentMcpAction;
  subject?: string;
  approvalScope?: 'manual' | 'scheduled-routine-post';
  approvalPhrase?: string;
  scamScreenStatus?: ScamScreenStatus;
}

export interface AgentMcpToolDecision {
  allowed: boolean;
  tier: AgentMcpTier;
  provider: AgentMcpProvider;
  tool: string;
  subject?: string;
  reason: string;
  requiresApprovalPhrase: 'APPROVE EXECUTION' | null;
  sideEffects: {
    publicPost: boolean;
    onchainWrite: boolean;
    walletProposalOnly: boolean;
    autonomousWalletExecution: false;
    secretMaterialCustody: false;
  };
}

const SECRET_PATTERNS = [
  /Bearer\s+[^\s,;"']+/gi,
  /sk-[A-Za-z0-9_-]{16,}/g,
  /token=[^\s&,;"']+/gi,
  /key=[^\s&,;"']+/gi,
  /secret=[^\s&,;"']+/gi,
  /password=[^\s&,;"']+/gi,
  /code=[A-Za-z0-9._~-]{8,}/gi,
  /state=[A-Za-z0-9._~-]{8,}/gi,
];

export function redactAgentMcpPolicyText(value = ''): string {
  return SECRET_PATTERNS.reduce((text, pattern) => text.replace(pattern, '[REDACTED]'), value).trim();
}

export function buildAgentMcpToolPolicy(): AgentMcpToolPolicy {
  return {
    providerRoles: {
      baseMcp: ['base-account-oauth', 'base-wallet-read', 'base-account-user-approval', 'base-identity'],
      coinbaseCdp: ['cdp-project-wallet-infra', 'managed-accounts', 'smart-accounts', 'token-balances', 'webhooks', 'x402'],
      d0xeddevBridge: ['repo-tools', 'social-tools', 'receipt-tools', 'read-only-wallet-context', 'proposal-router'],
    },
    bridgeTools: [
      'repo.inspect',
      'repo.open_pr',
      'social.draft_post',
      'social.queue_post',
      'social.review_mentions',
      'x402.create_receipt',
      'wallet.read_balance',
      'wallet.propose_transaction',
      'base.resolve_identity',
      'coinbase.create_smart_account',
      'discord.send_review_update',
      'telegram.send_private_admin_alert',
    ],
    invariants: [
      'No private-key custody or private-key export is exposed through the bridge.',
      'Wallet writes are proposal-only until scam screening passes and the operator supplies APPROVE EXECUTION.',
      'Even approved wallet proposals require manual Base Account or Coinbase wallet review/signing.',
      'Routine social writes may be autonomous only in scheduled-routine-post scope.',
    ],
  };
}

function baseDecision(request: AgentMcpToolRequest, allowed: boolean, tier: AgentMcpTier, reason: string): AgentMcpToolDecision {
  const normalizedTool = request.tool.toLowerCase();
  const isWalletIntent = request.action === 'wallet_proposal' || request.action === 'wallet_execute';
  const isWalletProposalFlow = request.action === 'wallet_proposal' || tier === 'wallet_proposal';

  return {
    allowed,
    tier,
    provider: request.provider,
    tool: redactAgentMcpPolicyText(request.tool),
    ...(request.subject ? { subject: redactAgentMcpPolicyText(request.subject) } : {}),
    reason: redactAgentMcpPolicyText(reason),
    requiresApprovalPhrase: isWalletProposalFlow ? 'APPROVE EXECUTION' : null,
    sideEffects: {
      publicPost: request.action === 'routine_write' && normalizedTool.startsWith('social.'),
      onchainWrite: isWalletIntent,
      walletProposalOnly: tier === 'wallet_proposal',
      autonomousWalletExecution: false,
      secretMaterialCustody: false,
    },
  };
}

export function classifyAgentMcpToolRequest(request: AgentMcpToolRequest): AgentMcpToolDecision {
  const normalizedTool = request.tool.toLowerCase();

  if (normalizedTool.includes('private_key') || normalizedTool.includes('export') || normalizedTool.includes('raw_sign')) {
    return baseDecision(request, false, 'blocked', 'Blocked: private key custody, export, or raw private-key signing is never exposed.');
  }

  if (request.action === 'read') {
    const readAllowed = normalizedTool.startsWith('wallet.read_');
    return baseDecision(
      request,
      readAllowed,
      readAllowed ? 'read_only' : 'blocked',
      readAllowed
        ? 'Allowed read-only context request; no public post, no onchain write, no wallet signature.'
        : 'Blocked: read-only classification is limited to wallet.read_* tools.',
    );
  }

  if (request.action === 'routine_write') {
    const routineAllowed =
      request.provider === 'd0xeddev-bridge' &&
      request.approvalScope === 'scheduled-routine-post' &&
      normalizedTool.startsWith('social.');
    return baseDecision(
      request,
      routineAllowed,
      routineAllowed ? 'routine_write' : 'blocked',
      routineAllowed
        ? 'Allowed scheduled routine social write through the D0xedDev bridge; no wallet side effects.'
        : 'Blocked: routine writes must be social.* tools using D0xedDev bridge scheduled-routine-post scope.',
    );
  }

  if (request.action === 'wallet_proposal') {
    if (!normalizedTool.includes('propose')) {
      return baseDecision(request, false, 'blocked', 'Blocked: wallet proposal flow is limited to proposal tools (must include "propose").');
    }
    if (request.scamScreenStatus !== 'passed') {
      return baseDecision(request, false, 'blocked', 'Blocked until scam screen passes; no wallet proposal or signing URL should be presented.');
    }
    if (request.approvalPhrase !== 'APPROVE EXECUTION') {
      return baseDecision(request, false, 'blocked', 'Blocked until operator supplies APPROVE EXECUTION for wallet proposal review.');
    }
    return baseDecision(
      request,
      true,
      'wallet_proposal',
      'Allowed as proposal-only: prepare review material but do not submit, sign, or broadcast a transaction.',
    );
  }

  return baseDecision(request, false, 'blocked', 'Wallet execution is never autonomous; use proposal-only flow and manual wallet approval.');
}

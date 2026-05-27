import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export type BaseMcpActionKind =
  | 'read_wallet'
  | 'read_portfolio'
  | 'prepare_x402_payment'
  | 'prepare_transfer'
  | 'prepare_swap'
  | 'prepare_protocol_interaction';

export type BaseMcpRiskLevel = 'low' | 'medium' | 'high' | 'blocked';

export interface BaseMcpDecisionReceiptInput {
  actionKind: BaseMcpActionKind;
  summary: string;
  wallet?: string;
  chain?: 'base' | string;
  target?: string;
  amount?: string;
  token?: string;
  mcpTool?: string;
  riskLevel?: BaseMcpRiskLevel;
  riskNotes?: string[];
  scamScreenStatus?: 'not_run' | 'passed' | 'needs_review' | 'blocked';
  requiresUserApproval?: boolean;
  operator?: string;
}

export interface BaseOnchainProposalInput extends BaseMcpDecisionReceiptInput {
  actionKind: Exclude<BaseMcpActionKind, 'read_wallet' | 'read_portfolio'>;
  approvalPhrase?: string;
  transaction?: {
    to?: string;
    value?: string;
    data?: string;
    chainId?: number;
  };
}

export interface BaseMcpDecisionReceipt {
  kind: 'base_mcp_decision_receipt';
  id: string;
  createdAt: string;
  actionKind: BaseMcpActionKind;
  summary: string;
  chain: string;
  wallet?: string;
  target?: string;
  amount?: string;
  token?: string;
  mcpTool?: string;
  review: {
    status: 'pending_review';
    operator?: string;
    approvalPhraseRequired: 'APPROVE EXECUTION';
  };
  sideEffects: {
    onchainWrite: boolean;
    requiresBaseAccountApproval: boolean;
    privateKeyCustody: false;
    autonomousExecution: false;
  };
  safety: {
    riskLevel: BaseMcpRiskLevel;
    scamScreenStatus: 'not_run' | 'passed' | 'needs_review' | 'blocked';
    riskNotes: string[];
  };
  transaction?: {
    to?: string;
    value?: string;
    chainId?: number;
    dataBytes: number | null;
    dataPreview: string;
  };
  approvalPresentation?: {
    status: 'blocked' | 'ready_for_user_review';
    reason: string;
  };
}

const SECRET_PATTERNS = [
  /Bearer\s+[^\s,;"']+/gi,
  /sk-[A-Za-z0-9_-]{16,}/g,
  /token=[^\s&,;"']+/gi,
  /key=[^\s&,;"']+/gi,
  /secret=[^\s&,;"']+/gi,
  /password=[^\s&,;"']+/gi,
  /code=[A-Za-z0-9._~-]{12,}/gi,
  /state=[A-Za-z0-9._~-]{12,}/gi,
];

export function redactBaseMcpReceiptText(value = ''): string {
  return SECRET_PATTERNS.reduce((text, pattern) => text.replace(pattern, '[REDACTED]'), value).trim();
}

function receiptId(input: BaseMcpDecisionReceiptInput, createdAt: string): string {
  const raw = `${createdAt}:${input.actionKind}:${input.wallet ?? ''}:${input.target ?? ''}:${input.amount ?? ''}:${input.token ?? ''}`;
  let hash = 0;
  for (let index = 0; index < raw.length; index += 1) {
    hash = (hash * 31 + raw.charCodeAt(index)) >>> 0;
  }
  return `base-mcp-${createdAt.replace(/[^0-9]/g, '').slice(0, 14)}-${hash.toString(16).padStart(8, '0')}`;
}

export function buildBaseMcpDecisionReceipt(input: BaseMcpDecisionReceiptInput): BaseMcpDecisionReceipt {
  const createdAt = new Date().toISOString();
  const actionIsWrite = ['prepare_x402_payment', 'prepare_transfer', 'prepare_swap', 'prepare_protocol_interaction'].includes(input.actionKind);
  const scamScreenStatus = input.scamScreenStatus ?? (actionIsWrite ? 'needs_review' : 'not_run');
  const riskLevel = input.riskLevel ?? (actionIsWrite ? 'medium' : 'low');
  const notes = [
    ...(input.riskNotes ?? []),
    actionIsWrite ? 'Onchain write proposal only; user must approve/sign in Base Account.' : 'Read-only Base MCP action; no onchain write.',
    'D0xedDev never stores private keys or autonomously signs transactions.',
  ].map((note) => redactBaseMcpReceiptText(note)).filter(Boolean);

  return {
    kind: 'base_mcp_decision_receipt',
    id: receiptId(input, createdAt),
    createdAt,
    actionKind: input.actionKind,
    summary: redactBaseMcpReceiptText(input.summary),
    chain: redactBaseMcpReceiptText(input.chain ?? 'base'),
    ...(input.wallet ? { wallet: redactBaseMcpReceiptText(input.wallet) } : {}),
    ...(input.target ? { target: redactBaseMcpReceiptText(input.target) } : {}),
    ...(input.amount ? { amount: redactBaseMcpReceiptText(input.amount) } : {}),
    ...(input.token ? { token: redactBaseMcpReceiptText(input.token) } : {}),
    ...(input.mcpTool ? { mcpTool: redactBaseMcpReceiptText(input.mcpTool) } : {}),
    review: {
      status: 'pending_review',
      ...(input.operator ? { operator: redactBaseMcpReceiptText(input.operator) } : {}),
      approvalPhraseRequired: 'APPROVE EXECUTION',
    },
    sideEffects: {
      onchainWrite: actionIsWrite,
      requiresBaseAccountApproval: input.requiresUserApproval ?? actionIsWrite,
      privateKeyCustody: false,
      autonomousExecution: false,
    },
    safety: {
      riskLevel,
      scamScreenStatus,
      riskNotes: notes,
    },
  };
}

function summarizeTransactionData(data = '0x'): { dataBytes: number | null; dataPreview: string } {
  const normalized = redactBaseMcpReceiptText(data || '0x');
  if (normalized === '0x') return { dataBytes: 0, dataPreview: '0x' };
  const hex = normalized.startsWith('0x') ? normalized.slice(2) : normalized;
  const isValidHex = /^[0-9a-fA-F]+$/.test(hex);
  const dataBytes = isValidHex ? Math.ceil(hex.length / 2) : null;
  const dataPreview = normalized.length <= 22 ? normalized : `${normalized.slice(0, 18)}…${normalized.slice(-8)}`;
  return { dataBytes, dataPreview };
}

export function buildBaseOnchainProposalReceipt(input: BaseOnchainProposalInput): BaseMcpDecisionReceipt {
  const receipt = buildBaseMcpDecisionReceipt({
    ...input,
    requiresUserApproval: true,
    scamScreenStatus: input.scamScreenStatus ?? 'needs_review',
    riskLevel: input.riskLevel ?? 'medium',
    riskNotes: [
      ...(input.riskNotes ?? []),
      'Proposal receipt only: no raw transaction is submitted and no wallet signature is requested by this helper.',
    ],
  });
  const scamPassed = receipt.safety.scamScreenStatus === 'passed' && receipt.safety.riskLevel !== 'blocked';
  const phraseApproved = input.approvalPhrase === 'APPROVE EXECUTION';
  const data = summarizeTransactionData(input.transaction?.data);
  return {
    ...receipt,
    transaction: input.transaction ? {
      ...(input.transaction.to ? { to: redactBaseMcpReceiptText(input.transaction.to) } : {}),
      ...(input.transaction.value ? { value: redactBaseMcpReceiptText(input.transaction.value) } : {}),
      ...(typeof input.transaction.chainId === 'number' ? { chainId: input.transaction.chainId } : {}),
      ...data,
    } : undefined,
    approvalPresentation: scamPassed && phraseApproved ? {
      status: 'ready_for_user_review',
      reason: 'Scam screen passed and operator supplied APPROVE EXECUTION; present transaction for manual wallet review only.',
    } : {
      status: 'blocked',
      reason: 'Blocked until scam screen passes and operator supplies APPROVE EXECUTION. No signing URL should be presented.',
    },
  };
}

export async function appendBaseMcpDecisionReceipt(path: string, receipt: BaseMcpDecisionReceipt): Promise<void> {
  const MAX_RECEIPTS = 100;
  await mkdir(dirname(path), { recursive: true });
  let existing: BaseMcpDecisionReceipt[] = [];
  try {
    const parsed = JSON.parse(await readFile(path, 'utf8'));
    if (Array.isArray(parsed)) existing = parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  existing = [receipt, ...existing].slice(0, MAX_RECEIPTS);
  await writeFile(path, `${JSON.stringify(existing, null, 2)}\n`, 'utf8');
}

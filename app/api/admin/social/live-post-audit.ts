import { mkdir, readFile, writeFile } from "fs/promises";
import { dirname } from "path";

export interface LivePostAuditReceipt {
  id: string;
  queueItemId: string;
  mentionId: string;
  platform: "x";
  platformPostId: string;
  text: string;
  actor: string;
  note?: string;
  dryRun: boolean;
  createdAt: string;
}

export interface LivePostAuditLog {
  receipts: LivePostAuditReceipt[];
}

export function createEmptyLivePostAuditLog(): LivePostAuditLog {
  return { receipts: [] };
}

export function normalizeLivePostAuditLog(value: unknown): LivePostAuditLog {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return createEmptyLivePostAuditLog();
  }
  const raw = value as Partial<LivePostAuditLog>;
  return {
    receipts: Array.isArray(raw.receipts)
      ? raw.receipts.filter(isLivePostAuditReceipt).map((receipt) => ({
          id: receipt.id,
          queueItemId: receipt.queueItemId,
          mentionId: receipt.mentionId,
          platform: "x",
          platformPostId: receipt.platformPostId,
          text: receipt.text,
          actor: receipt.actor,
          ...(typeof receipt.note === "string" ? { note: receipt.note } : {}),
          dryRun: Boolean(receipt.dryRun),
          createdAt: receipt.createdAt,
        }))
      : [],
  };
}

export async function readLivePostAuditLog(
  path: string,
): Promise<LivePostAuditLog> {
  try {
    const raw = await readFile(path, "utf-8");
    return normalizeLivePostAuditLog(JSON.parse(raw));
  } catch {
    return createEmptyLivePostAuditLog();
  }
}

export async function appendLivePostAuditReceipt(
  path: string,
  receipt: LivePostAuditReceipt,
): Promise<LivePostAuditLog> {
  const current = await readLivePostAuditLog(path);
  const next = { receipts: [receipt, ...current.receipts].slice(0, 250) };
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(next, null, 2)}\n`);
  return next;
}

function isLivePostAuditReceipt(value: unknown): value is LivePostAuditReceipt {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const receipt = value as Partial<LivePostAuditReceipt>;
  return (
    typeof receipt.id === "string" &&
    typeof receipt.queueItemId === "string" &&
    typeof receipt.mentionId === "string" &&
    typeof receipt.platformPostId === "string" &&
    typeof receipt.text === "string" &&
    typeof receipt.actor === "string" &&
    typeof receipt.createdAt === "string"
  );
}

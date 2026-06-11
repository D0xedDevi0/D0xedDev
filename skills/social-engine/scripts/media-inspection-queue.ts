/**
 * Media Inspection Queue
 * Simple in-memory queue for mentions requiring visual analysis.
 * Future: persist to file/DB + expose via admin surface.
 */

import { mediaNeedsVisualAnalysis, type ReplyMediaContext } from './reply-strategy.js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export interface MediaQueueEntry {
  tweetId: string;
  author: string;
  text: string;
  media: ReplyMediaContext[];
  queuedAt: string;
  status: 'pending' | 'analyzed' | 'escalated';
}

export class MediaInspectionQueue {
  protected queue: MediaQueueEntry[] = [];

  add(entry: Omit<MediaQueueEntry, 'queuedAt' | 'status'>): MediaQueueEntry {
    if (!mediaNeedsVisualAnalysis(entry.media)) {
      throw new Error('Entry does not require visual analysis');
    }

    const fullEntry: MediaQueueEntry = {
      ...entry,
      queuedAt: new Date().toISOString(),
      status: 'pending',
    };

    const existingIndex = this.queue.findIndex(e => e.tweetId === entry.tweetId);
    if (existingIndex >= 0) {
      this.queue[existingIndex] = fullEntry;
    } else {
      this.queue.push(fullEntry);
    }
    return fullEntry;
  }

  peek(): MediaQueueEntry | undefined {
    return this.queue.find(e => e.status === 'pending');
  }

  size(): number {
    return this.queue.filter(e => e.status === 'pending').length;
  }

  markAnalyzed(tweetId: string): boolean {
    const entry = this.queue.find(e => e.tweetId === tweetId && e.status === 'pending');
    if (entry) {
      entry.status = 'analyzed';
      return true;
    }
    return false;
  }

  escalate(tweetId: string): boolean {
    const entry = this.queue.find(e => e.tweetId === tweetId && e.status === 'pending');
    if (entry) {
      entry.status = 'escalated';
      return true;
    }
    return false;
  }

  getAllPending(): MediaQueueEntry[] {
    return this.queue.filter(e => e.status === 'pending');
  }

  getAll(): MediaQueueEntry[] {
    return [...this.queue];
  }

  protected replaceAll(entries: MediaQueueEntry[]): void {
    this.queue = entries;
  }
}

export class PersistentMediaInspectionQueue extends MediaInspectionQueue {
  constructor(private readonly path: string) {
    super();
  }

  static async load(path: string): Promise<PersistentMediaInspectionQueue> {
    const queue = new PersistentMediaInspectionQueue(path);
    queue.replaceAll(await readMediaInspectionQueueFile(path));
    return queue;
  }

  override add(entry: Omit<MediaQueueEntry, 'queuedAt' | 'status'>): MediaQueueEntry {
    const fullEntry = super.add(entry);
    this.persistSync();
    return fullEntry;
  }

  override markAnalyzed(tweetId: string): boolean {
    const updated = super.markAnalyzed(tweetId);
    if (updated) this.persistSync();
    return updated;
  }

  override escalate(tweetId: string): boolean {
    const updated = super.escalate(tweetId);
    if (updated) this.persistSync();
    return updated;
  }

  private persistSync(): void {
    writeMediaInspectionQueueFileSync(this.path, this.getAll());
  }
}

export async function createPersistentMediaInspectionQueue(
  path: string,
): Promise<PersistentMediaInspectionQueue> {
  return PersistentMediaInspectionQueue.load(path);
}

export async function readMediaInspectionQueueFile(
  path: string,
): Promise<MediaQueueEntry[]> {
  try {
    const raw = JSON.parse(await readFile(path, 'utf-8'));
    const entries = Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object' && Array.isArray(raw.items)
        ? raw.items
        : [];
    return entries.filter(isMediaQueueEntry).map(normalizeMediaQueueEntry);
  } catch {
    return [];
  }
}

export async function writeMediaInspectionQueueFile(
  path: string,
  entries: MediaQueueEntry[],
): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(entries, null, 2)}\n`);
}

export function writeMediaInspectionQueueFileSync(
  path: string,
  entries: MediaQueueEntry[],
): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(entries, null, 2)}\n`);
}

function isMediaQueueEntry(value: unknown): value is MediaQueueEntry {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const entry = value as Partial<MediaQueueEntry>;
  return (
    typeof entry.tweetId === 'string' &&
    typeof entry.author === 'string' &&
    typeof entry.text === 'string' &&
    typeof entry.queuedAt === 'string' &&
    (entry.status === 'pending' || entry.status === 'analyzed' || entry.status === 'escalated') &&
    Array.isArray(entry.media)
  );
}

function normalizeMediaQueueEntry(entry: MediaQueueEntry): MediaQueueEntry {
  return {
    tweetId: entry.tweetId.trim(),
    author: entry.author.trim(),
    text: entry.text.trim().slice(0, 500),
    media: entry.media,
    queuedAt: entry.queuedAt,
    status: entry.status,
  };
}

export interface MediaQueueMetrics {
  totalPending: number;
  totalAnalyzed: number;
  totalEscalated: number;
  totalProcessed: number;
}

export function getQueueMetrics(queue: MediaInspectionQueue): MediaQueueMetrics {
  const all = queue.getAll();
  return {
    totalPending: all.filter((e) => e.status === 'pending').length,
    totalAnalyzed: all.filter((e) => e.status === 'analyzed').length,
    totalEscalated: all.filter((e) => e.status === 'escalated').length,
    totalProcessed: all.filter((e) => e.status !== 'pending').length,
  };
}

/**
 * 🟦 NOT SO BASED — list store
 *
 * JSON-file persistence (same pattern as watchlist/kill-switch in the repo).
 * Holds confirmed + pending "Not So Based" actors reported by the community
 * and verified by admin (Cody / Based NUKEM).
 *
 * Entry shape:
 *   {
 *     id:          string   // stable slug
 *     type:        'x-handle' | 'wallet' | 'token'
 *     value:       string   // normalized lookup key (lowercased where relevant)
 *     displayName: string   // human label shown on site
 *     reason:      string   // why they're listed
 *     evidence:    string   // optional proof / context
 *     addedBy:     string   // who reported (handle or 'system')
 *     verified:    boolean  // admin-verified = shown publicly as confirmed
 *     addedAt:     string   // ISO timestamp
 *     updatedAt:   string   // ISO timestamp
 *   }
 */

import { readFile, writeFile, mkdir } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(__dirname, '../data');
const LIST_PATH = resolve(DATA_DIR, 'nukem-list.json');

const EMPTY = { version: 1, updatedAt: null, entries: [] };

async function ensureDir() {
  await mkdir(DATA_DIR, { recursive: true });
}

export async function readList() {
  try {
    const raw = await readFile(LIST_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.entries)) return { ...EMPTY, ...parsed, entries: [] };
    return parsed;
  } catch {
    return { ...EMPTY };
  }
}

export async function writeList(list) {
  await ensureDir();
  const next = { ...list, updatedAt: new Date().toISOString() };
  await writeFile(LIST_PATH, JSON.stringify(next, null, 2), 'utf-8');
  return next;
}

function normalize(type, value) {
  const v = String(value || '').trim();
  if (type === 'wallet' || type === 'token') return v.toLowerCase();
  return v.toLowerCase(); // x-handle
}

/** Find a matching entry by type+value (case-insensitive). */
export async function findEntry(type, value) {
  const list = await readList();
  const key = normalize(type, value);
  return list.entries.find((e) => e.type === type && normalize(e.type, e.value) === key) || null;
}

/** Public view: only verified entries, sanitized (no internal fields leaked). */
export async function getPublicList() {
  const list = await readList();
  const verified = list.entries
    .filter((e) => e.verified === true)
    .sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt))
    .map((e) => ({
      id: e.id,
      type: e.type,
      value: e.value,
      displayName: e.displayName,
      reason: e.reason,
      evidence: e.evidence || '',
      addedBy: e.addedBy,
      addedAt: e.addedAt,
    }));
  return { version: list.version, updatedAt: list.updatedAt, count: verified.length, entries: verified };
}

function slugify(input) {
  return String(input)
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

/**
 * Add (or update) an entry. If an entry with the same type+value exists,
 * it is updated in place (preserving verified state unless explicitly set).
 */
export async function upsertEntry({ type, value, displayName, reason, evidence, addedBy, verified = false }) {
  if (!['x-handle', 'wallet', 'token'].includes(type)) {
    throw new Error(`Invalid entry type: ${type}`);
  }
  if (!value) throw new Error('value is required');
  const list = await readList();
  const key = normalize(type, value);
  const id = `${type}:${key}`;
  const existing = list.entries.find((e) => e.type === type && normalize(e.type, e.value) === key);
  const now = new Date().toISOString();

  if (existing) {
    existing.displayName = displayName || existing.displayName;
    existing.reason = reason || existing.reason;
    existing.evidence = evidence !== undefined ? evidence : existing.evidence;
    existing.addedBy = addedBy || existing.addedBy;
    if (typeof verified === 'boolean') existing.verified = verified;
    existing.updatedAt = now;
  } else {
    list.entries.push({
      id,
      type,
      value,
      displayName: displayName || value,
      reason: reason || '',
      evidence: evidence || '',
      addedBy: addedBy || 'system',
      verified: Boolean(verified),
      addedAt: now,
      updatedAt: now,
    });
  }
  return writeList(list);
}

export async function setVerified(id, verified) {
  const list = await readList();
  const entry = list.entries.find((e) => e.id === id);
  if (!entry) return null;
  entry.verified = Boolean(verified);
  entry.updatedAt = new Date().toISOString();
  await writeList(list);
  return entry;
}

export async function removeEntry(id) {
  const list = await readList();
  const before = list.entries.length;
  list.entries = list.entries.filter((e) => e.id !== id);
  if (list.entries.length === before) return false;
  await writeList(list);
  return true;
}

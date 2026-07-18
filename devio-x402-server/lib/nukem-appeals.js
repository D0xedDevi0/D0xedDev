/**
 * 🟦 NOT SO BASED — appeals + community reports store
 *
 * Two user-initiated submission flows, kept in one JSON file:
 *   - appeals  → a listed actor contests their listing (needs a contact for resolution)
 *   - reports  → anyone can report a new Not So Based actor with evidence
 *
 * Privacy note: the `contact` field on appeals is user-submitted explicitly so
 * we can reach them about their appeal. We never collect it without consent and
 * never log submission bodies into telemetry. Reports are pseudonymous by default.
 *
 * Entry shape (submission):
 *   {
 *     id:           string
 *     kind:         'appeal' | 'report'
 *     entryId?:     string   // appeal: references a list entry id
 *     targetType?:  'x-handle' | 'wallet' | 'token'   // report
 *     targetValue?: string   // report target / appeal target value
 *     displayName?: string
 *     contact?:     string   // appeal only (how to reach them)
 *     reason?:      string   // report: why they belong on the list
 *     evidence?:    string   // report: proof / context
 *     message?:     string   // appeal: their rebuttal
 *     reportedBy?:  string
 *     status:       'pending' | 'reviewing' | 'upheld' | 'overturned' | 'dismissed' | 'resolved'
 *     reviewNote?:  string   // admin note
 *     createdAt:    string
 *     updatedAt:    string
 *   }
 */

import { readFile, writeFile, mkdir } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(__dirname, '../data');
const SUB_PATH = resolve(DATA_DIR, 'nukem-submissions.json');

const EMPTY = { version: 1, updatedAt: null, submissions: [] };
const VALID_TYPES = ['x-handle', 'wallet', 'token'];
const VALID_STATUS = ['pending', 'reviewing', 'upheld', 'overturned', 'dismissed', 'resolved'];

async function ensureFile() {
  await mkdir(DATA_DIR, { recursive: true });
}

async function readAll() {
  try {
    const raw = await readFile(SUB_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.submissions)) return { ...EMPTY, submissions: [] };
    return parsed;
  } catch {
    return { ...EMPTY };
  }
}

async function writeAll(store) {
  await ensureFile();
  const next = { ...store, updatedAt: new Date().toISOString() };
  await writeFile(SUB_PATH, JSON.stringify(next, null, 2), 'utf-8');
  return next;
}

function clampStr(v, n) {
  return String(v == null ? '' : v).trim().slice(0, n);
}

/**
 * Add a submission. `kind` selects validation rules.
 */
export async function addSubmission(input = {}) {
  const kind = input.kind === 'appeal' ? 'appeal' : 'report';
  const now = new Date().toISOString();

  let entry;
  if (kind === 'appeal') {
    const targetValue = clampStr(input.targetValue, 160);
    if (!targetValue) throw new Error('Appeal requires a target (handle/wallet/token).');
    entry = {
      id: `appeal:${randomUUID().slice(0, 8)}`,
      kind,
      entryId: clampStr(input.entryId, 80) || undefined,
      targetValue,
      targetType: undefined,
      displayName: undefined,
      contact: clampStr(input.contact, 160),
      reason: undefined,
      evidence: undefined,
      message: clampStr(input.message, 2000),
      reportedBy: undefined,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
  } else {
    const targetType = VALID_TYPES.includes(input.targetType) ? input.targetType : null;
    const targetValue = clampStr(input.targetValue, 160);
    if (!targetType) throw new Error('Report requires a valid type (x-handle/wallet/token).');
    if (!targetValue) throw new Error('Report requires a target value.');
    if (!clampStr(input.reason, 1000)) throw new Error('Report requires a reason.');
    entry = {
      id: `report:${randomUUID().slice(0, 8)}`,
      kind,
      entryId: undefined,
      targetType,
      targetValue,
      displayName: clampStr(input.displayName, 120),
      contact: undefined,
      reason: clampStr(input.reason, 1000),
      evidence: clampStr(input.evidence, 2000),
      message: undefined,
      reportedBy: clampStr(input.reportedBy, 80) || 'anon',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
  }

  const store = await readAll();
  store.submissions.push(entry);
  await writeAll(store);
  return entry;
}

export async function listSubmissions({ kind, status } = {}) {
  const store = await readAll();
  return store.submissions
    .filter((s) => (kind ? s.kind === kind : true))
    .filter((s) => (status ? s.status === status : true))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function getSubmission(id) {
  const store = await readAll();
  return store.submissions.find((s) => s.id === id) || null;
}

/**
 * Admin review: set status (and optional note). Returns updated entry or null.
 */
export async function setStatus(id, status, note) {
  if (!VALID_STATUS.includes(status)) throw new Error(`Invalid status: ${status}`);
  const store = await readAll();
  const entry = store.submissions.find((s) => s.id === id);
  if (!entry) return null;
  entry.status = status;
  if (typeof note === 'string') entry.reviewNote = clampStr(note, 1000);
  entry.updatedAt = new Date().toISOString();
  await writeAll(store);
  return entry;
}

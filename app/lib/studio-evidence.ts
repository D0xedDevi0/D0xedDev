export const RECEIPT_MAX_BYTES = 4096;
export const ARTIFACT_MAX_BYTES = 16 * 1024 * 1024;
const KIND = 'd0xeddev.studio.artifact';
const KEYS = 'bytes,sha256,title,type,version';

function validSize(size: unknown): size is number {
  return typeof size === 'number' && Number.isInteger(size) && size > 0 && size <= ARTIFACT_MAX_BYTES;
}

function validTitle(title: unknown): title is string {
  return typeof title === 'string' && title.length > 0 && title.length <= 100 && title === title.trim();
}

async function digest(file: Blob) {
  if (!validSize(file.size)) throw new Error('Choose an artifact between 1 byte and 16 MiB.');
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function createReceipt(title: string, file: Blob) {
  const cleanTitle = title.trim();
  if (!validTitle(cleanTitle)) throw new Error('Enter a shareable title (1–100 characters).');
  return { type: KIND, version: 1, title: cleanTitle, sha256: await digest(file), bytes: file.size };
}

export async function verifyReceipt(text: string, file: Blob): Promise<boolean> {
  if (new TextEncoder().encode(text).length > RECEIPT_MAX_BYTES) throw new Error('Receipt exceeds 4 KiB.');
  const record = JSON.parse(text);
  if (!record || typeof record !== 'object' || Object.keys(record).sort().join(',') !== KEYS ||
      record.type !== KIND || record.version !== 1 || !validTitle(record.title) || !validSize(record.bytes) ||
      typeof record.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(record.sha256)) {
    throw new Error('Not a supported Studio artifact receipt.');
  }
  return file.size === record.bytes && await digest(file) === record.sha256;
}

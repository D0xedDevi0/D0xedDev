/**
 * Social Engine — Farcaster Client
 * Neynar API v2 wrapper. Supports DRY_RUN mode for safe testing.
 *
 * Required env vars:
 *   NEYNAR_API_KEY
 *   NEYNAR_CLIENT_ID (Signer UUID)
 *   SOCIAL_DRY_RUN=true (default: true)
 */

import { fetchJson } from '../../../lib/llm-router.js'; // Wait, it's not exported. Let's use native fetch.

export interface CastResult {
  hash: string;
  text: string;
  dryRun: boolean;
}

export interface Cast {
  hash: string;
  text: string;
  authorFid?: number;
  createdAt?: string;
  parentHash?: string;
}

function isDryRun(): boolean {
  return process.env.SOCIAL_DRY_RUN !== 'false';
}

function getNeynarKey(): string {
  const key = process.env.NEYNAR_API_KEY;
  if (!key) throw new Error('NEYNAR_API_KEY missing');
  return key;
}

function getSignerUuid(): string {
  const uuid = process.env.NEYNAR_CLIENT_ID;
  if (!uuid) throw new Error('NEYNAR_CLIENT_ID (Signer UUID) missing');
  return uuid;
}

async function neynarFetch(method: string, path: string, body?: any) {
  const url = `https://api.neynar.com/v2/farcaster${path}`;
  const options: RequestInit = {
    method,
    headers: {
      'api_key': getNeynarKey(),
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
  };
  if (body) options.body = JSON.stringify(body);

  const res = await fetch(url, options);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Neynar API Error (${res.status}): ${errText}`);
  }
  return await res.json();
}

// ─── Core Actions ─────────────────────────────────────────────────────────────

/**
 * Publish a new cast to Farcaster.
 */
export async function postCast(text: string, parentHash?: string): Promise<CastResult> {
  if (text.length > 320) {
    throw new Error(`Cast too long: ${text.length} chars (max 320)`);
  }

  if (isDryRun()) {
    console.log(`[farcaster-client] DRY_RUN — would post cast:\n  "${text}"`);
    return { hash: `dry-${Date.now()}`, text, dryRun: true };
  }

  const payload: any = {
    signer_uuid: getSignerUuid(),
    text,
  };
  if (parentHash) payload.replyTo = parentHash;

  const result = await neynarFetch('POST', '/cast', payload);
  console.log(`[farcaster-client] Posted cast: ${result.cast.hash}`);
  
  return { hash: result.cast.hash, text: result.cast.text, dryRun: false };
}

/**
 * Reply to an existing cast.
 */
export async function replyToCast(targetHash: string, text: string): Promise<CastResult> {
  return postCast(text, targetHash);
}

/**
 * Like a cast.
 */
export async function likeCast(targetHash: string): Promise<void> {
  if (isDryRun()) {
    console.log(`[farcaster-client] DRY_RUN — would like cast: ${targetHash}`);
    return;
  }

  await neynarFetch('POST', '/reaction', {
    signer_uuid: getSignerUuid(),
    reaction_type: 'like',
    target: targetHash,
  });
  console.log(`[farcaster-client] Liked cast: ${targetHash}`);
}

/**
 * Recast a cast.
 */
export async function recast(targetHash: string): Promise<void> {
  if (isDryRun()) {
    console.log(`[farcaster-client] DRY_RUN — would recast: ${targetHash}`);
    return;
  }

  await neynarFetch('POST', '/reaction', {
    signer_uuid: getSignerUuid(),
    reaction_type: 'recast',
    target: targetHash,
  });
  console.log(`[farcaster-client] Recasted: ${targetHash}`);
}

/**
 * Fetch recent mentions for a specific FID.
 * (Requires the FID of our authenticated account to filter).
 */
export async function fetchMentions(fid: number, limit = 20): Promise<Cast[]> {
  // Neynar currently supports fetching notifications or fetching a specific user's feed.
  // For agent mentions, we usually hit /notifications
  const res = await neynarFetch('GET', `/notifications?fid=${fid}&limit=${limit}&type=mentions`);
  
  return res.notifications.map((n: any) => ({
    hash: n.cast.hash,
    text: n.cast.text,
    authorFid: n.cast.author.fid,
    createdAt: n.cast.timestamp,
    parentHash: n.cast.parent_hash,
  }));
}

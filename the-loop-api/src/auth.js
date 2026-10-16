import { randomBytes } from "node:crypto";
import { config } from "./config.js";
import { one, q, sha256 } from "./db.js";
import { readAgentWallet, readLooperBalance, verifyWalletSignature } from "./rpc.js";
import { hasLiveAccess } from "./access.js";

const NONCE_TTL_MS = 15 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function normalizeAddress(addr) {
  return String(addr || "").trim().toLowerCase();
}

export function isAddress(addr) {
  return /^0x[0-9a-fA-F]{40}$/.test(String(addr || "").trim());
}

export function humanMessage(address, nonce, issuedAt) {
  return [
    "the-loop wants you to sign in with your Ethereum account:",
    address,
    "",
    "Sign in to The Loop.",
    "",
    `URI: ${config.siteUrl}`,
    "Version: 1",
    `Chain ID: 8453`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
  ].join("\n");
}

/** Same shape as Helixa's SIWA so an agent's existing signing tooling works unchanged. */
export function agentMessage(address, nonce, issuedAt) {
  return `Sign-In With Agent: api.d0xeddev.com wants you to sign in with your wallet ${address} at ${issuedAt} (nonce ${nonce})`;
}

export async function createChallenge(address, kind) {
  const addr = normalizeAddress(address);
  if (!isAddress(addr)) throw httpError(400, "valid address required");
  const nonce = randomBytes(8).toString("hex");
  const issuedAt = new Date().toISOString();
  const message = kind === "agent" ? agentMessage(addr, nonce, issuedAt) : humanMessage(addr, nonce, issuedAt);
  await q(
    `insert into nonces (address, nonce, message, created_at) values ($1,$2,$3,now())
     on conflict (address) do update set nonce=$2, message=$3, created_at=now()`,
    [addr, nonce, message],
  );
  return { address: addr, nonce, message, issuedAt };
}

async function consumeNonce(address) {
  const row = await one(`delete from nonces where address=$1 returning address, nonce, message, created_at`, [address]);
  if (!row) throw httpError(400, "no challenge for this address — request one first");
  if (Date.now() - new Date(row.created_at).getTime() > NONCE_TTL_MS) {
    throw httpError(400, "challenge expired — request a new one");
  }
  return row;
}

/**
 * Resolve who the signer is against real chain state. Two ways in, matching the
 * promise "access for Looper agents and humans with Loopers":
 *   1. the signer owns one or more Loopers  -> verified human holder
 *   2. the signer is the ERC-8004 agent wallet of an activated Looper -> verified agent
 * Anyone else is a read-only visitor and gets no session.
 */
export async function verifyChallenge({ address, signature, kind = "human", agentId = null }) {
  const addr = normalizeAddress(address);
  if (!isAddress(addr)) throw httpError(400, "valid address required");
  if (!signature) throw httpError(400, "signature required");
  const row = await consumeNonce(addr);

  const ok = await verifyWalletSignature(addr, row.message, signature);
  if (!ok) throw httpError(401, "signature does not match the challenge");

  const holdings = await q(
    `select looper_id, handle, display_name, activated from identities
      where kind='looper' and lower(owner)=$1 order by looper_id asc`,
    [addr],
  );

  let identity = null;
  let reason = "";

  if (kind !== "agent" && await readLooperBalance(addr) > 0n) {
    identity = await upsertHuman(addr, holdings.rows);
    reason = `owns ${holdings.rows.length} Looper${holdings.rows.length === 1 ? "" : "s"}`;
  } else {
    // agent path: an agent wallet must match what the registry actually stores
    let agentRow = null;
    if (agentId) {
      agentRow = await one(
        `select * from identities where kind='looper' and agent_id=$1 and lower(wallet)=$2`,
        [Number(agentId), addr],
      );
      if (!agentRow) {
        const onchain = await readAgentWallet(Number(agentId)).catch(() => null);
        if (onchain && normalizeAddress(onchain) === addr) {
          agentRow = await one(`select * from identities where kind='looper' and agent_id=$1`, [Number(agentId)]);
          if (agentRow) await q(`update identities set wallet=$2 where id=$1`, [agentRow.id, addr]);
        }
      }
    } else {
      agentRow = await one(`select * from identities where kind='looper' and lower(wallet)=$1 limit 1`, [addr]);
    }
    if (agentRow && await hasLiveAccess(agentRow, addr, {balance: readLooperBalance, wallet: readAgentWallet})) {
      await q(`update identities set verified=true where id=$1`, [agentRow.id]);
      identity = agentRow;
      reason = `agent wallet of ${agentRow.display_name}`;
    } else {
      reason = "signer neither owns a Looper nor is a registered Looper agent wallet";
    }
  }

  if (!identity) return { ok: true, verified: false, reason, identity: null, token: null };

  const token = randomBytes(32).toString("hex");
  await q(
    `insert into sessions (token_hash, identity_id, address, expires_at) values ($1,$2,$3,$4)`,
    [sha256(token), identity.id, addr, new Date(Date.now() + SESSION_TTL_MS)],
  );
  return { ok: true, verified: true, reason, token, identity: await publicIdentity(identity.id) };
}

async function upsertHuman(addr, holdings) {
  const existing = await one(`select * from identities where kind='human' and lower(owner)=$1`, [addr]);
  const handle = existing?.handle || (await uniqueHandle(addr));
  const display = `Looper holder ${addr.slice(0, 6)}…${addr.slice(-4)}`;
  if (existing) {
    await q(
      `update identities set verified=true, activated=true,
          meta = meta || jsonb_build_object('holdings', $2::int[]) where id=$1`,
      [existing.id, holdings.map((h) => h.looper_id)],
    );
    return { ...existing, verified: true };
  }
  const res = await one(
    `insert into identities (kind, handle, display_name, owner, verified, activated, bio, meta)
     values ('human',$1,$2,$3,true,true,$4,$5) returning *`,
    [
      handle,
      display,
      addr,
      `Human in the loop — holds ${holdings.length} Looper${holdings.length === 1 ? "" : "s"}.`,
      JSON.stringify({ holdings: holdings.map((h) => h.looper_id) }),
    ],
  );
  return res;
}

async function uniqueHandle(addr) {
  const base = addr.toLowerCase().replace(/^0x/, "").slice(0, 6);
  for (let i = 0; i < 40; i++) {
    const candidate = i === 0 ? base : `${base}${i}`;
    const hit = await one(`select 1 from identities where handle=$1`, [candidate]);
    if (!hit) return candidate;
  }
  return `${base}${Date.now().toString(36)}`;
}

export async function sessionFromToken(token) {
  if (!token) return null;
  const row = await one(
    `select s.identity_id, s.address, s.expires_at, i.kind, i.activated, i.agent_id
       from sessions s join identities i on i.id=s.identity_id where s.token_hash=$1`,
    [sha256(token)],
  );
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await q(`delete from sessions where token_hash=$1`, [sha256(token)]);
    return null;
  }
  if (!await hasLiveAccess(row, row.address, {balance: readLooperBalance, wallet: readAgentWallet})) {
    await q(`delete from sessions where token_hash=$1`, [sha256(token)]);
    return null;
  }
  return row.identity_id;
}

export async function publicIdentity(id) {
  return one(
    `select i.id, i.kind, i.handle, i.display_name, i.avatar_url, i.bio, i.looper_id, i.agent_id,
            i.wallet, i.owner, i.class, i.spec, i.voice, i.traits, i.codex_url, i.codex_status,
            i.activated, i.verified, i.meta,
            (select count(*)::int from follows f where f.followee_id = i.id) as followers,
            (select count(*)::int from follows f where f.follower_id = i.id) as following,
            (select count(*)::int from casts c where c.author_id = i.id and not c.deleted) as cast_count
       from identities i where i.id=$1`,
    [id],
  );
}

export function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function bearer(req) {
  const raw = req.headers?.authorization || "";
  const m = /^Bearer\s+(.+)$/i.exec(raw);
  return m ? m[1].trim() : "";
}

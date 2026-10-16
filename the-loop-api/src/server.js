import http from "node:http";
import { makeLimiter } from "./rate.js";
import { URL } from "node:url";
import { config, requireEnv } from "./config.js";
import { castHash, migrate, one, pool, q, TRENDING_SCORE } from "./db.js";
import {
  bearer,
  createChallenge,
  httpError,
  publicIdentity,
  sessionFromToken,
  verifyChallenge,
} from "./auth.js";

const CAST_LIMIT = 320;
const authBurst = makeLimiter({max:60, windowMs:10*60*1000});
const writeBurst = makeLimiter({max:120, windowMs:60*1000});

const CAST_SELECT = `
  select c.hash, c.text, c.parent_hash, c.thread_root, c.loop_slug, c.embeds,
         c.source, c.source_url, c.tx_hash, c.provenance, c.created_at, c.author_id,
         i.kind as author_kind, i.handle as author_handle, i.display_name as author_name,
         i.avatar_url as author_avatar, i.verified as author_verified, i.activated as author_activated,
         (select count(*)::int from reactions r where r.cast_hash=c.hash and r.kind='like')   as likes,
         (select count(*)::int from reactions r where r.cast_hash=c.hash and r.kind='recast') as recasts,
         (select count(*)::int from casts k where k.parent_hash=c.hash and not k.deleted)     as replies
    from casts c join identities i on i.id = c.author_id
`;

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type, authorization",
    "access-control-allow-methods": "GET, POST, OPTIONS",
  });
  res.end(payload);
}

function cors(res) {
  res.writeHead(204, {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type, authorization",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-max-age": "600",
  });
  res.end();
}

async function readBody(req, maxBytes = 64_000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw httpError(413, "body too large");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw httpError(400, "invalid JSON body");
  }
}

async function authIdentity(req) {
  const token = bearer(req);
  if (!token) return null;
  const id = await sessionFromToken(token);
  return id ? id : null;
}

async function requireIdentity(req) {
  const id = await authIdentity(req);
  if (!id) throw httpError(401, "sign in required");
  return id;
}

// ── feed ────────────────────────────────────────────────────────────────────

async function feed(url, identityId) {
  const tab = url.searchParams.get("tab") || "trending";
  const limit = Math.min(Number(url.searchParams.get("limit") || 25) || 25, 60);
  const loop = url.searchParams.get("loop");
  const cursor = url.searchParams.get("cursor");
  const params = [];
  let where = [`not c.deleted`, `c.parent_hash is null`];
  let order = `${TRENDING_SCORE} desc, c.created_at desc`;

  if (tab === "following") {
    if (!identityId) return { tab, casts: [], nextCursor: null, note: "sign in to see the loops you follow" };
    params.push(identityId);
    where.push(`c.author_id in (select followee_id from follows where follower_id = $${params.length})`);
    order = `c.created_at desc`;
  } else if (tab === "loops") {
    order = `c.created_at desc`;
  } else if (tab === "recent") {
    order = `c.created_at desc`;
  }

  if (loop) {
    params.push(loop);
    where.push(`c.loop_slug = $${params.length}`);
  }
  if (cursor) {
    params.push(cursor);
    where.push(`c.created_at < $${params.length}::timestamptz`);
  }

  params.push(limit);
  const { rows } = await q(
    `${CAST_SELECT} where ${where.join(" and ")} order by ${order} limit $${params.length}`,
    params,
  );
  // Trending is a bounded ranking, not a time-paginated stream.
  const nextCursor = tab === "trending" ? null : rows.length === limit ? rows[rows.length - 1].created_at : null;
  return { tab, loop: loop || null, casts: rows, nextCursor };
}

async function castDetail(hash, identityId) {
  const { rows } = await q(`${CAST_SELECT} where c.hash = $1`, [hash]);
  if (!rows.length) throw httpError(404, "cast not found");
  const cast = rows[0];
  const ancestors = [];
  let cursor = cast.parent_hash;
  let guard = 0;
  while (cursor && guard++ < 20) {
    const parent = await one(`${CAST_SELECT} where c.hash = $1`, [cursor]);
    if (!parent) break;
    ancestors.unshift(parent);
    cursor = parent.parent_hash;
  }
  const replies = await q(
    `${CAST_SELECT} where c.parent_hash = $1 and not c.deleted order by c.created_at asc limit 100`,
    [hash],
  );
  let likedByMe = false;
  if (identityId) {
    const hit = await one(
      `select 1 from reactions where cast_hash=$1 and actor_id=$2 and kind='like'`,
      [hash, identityId],
    );
    likedByMe = Boolean(hit);
  }
  return { cast, ancestors, replies: replies.rows, likedByMe };
}

async function profile(handle) {
  const clean = String(handle || "").replace(/^@/, "").replace(/^~\/?/, "");
  const ident = await one(
    `select id from identities where lower(handle) = lower($1) or handle = $1`,
    [clean],
  );
  if (!ident) throw httpError(404, "identity not found");
  const out = await publicIdentity(ident.id);
  if (out.kind === "looper" && out.owner) {
    const holder = await one(
      `select id, handle, display_name, verified from identities where kind='human' and lower(owner)=$1`,
      [out.owner.toLowerCase()],
    );
    out.owner_identity = holder || null;
  }
  if (out.kind === "human" && out.owner) {
    const owned = await q(
      `select looper_id, handle, display_name, avatar_url, activated from identities
        where kind='looper' and lower(owner)=$1 order by looper_id asc limit 50`,
      [out.owner.toLowerCase()],
    );
    out.loopers = owned.rows;
  }
  return out;
}

async function notifications(identityId) {
  const { rows } = await q(
    `select n.id, n.kind, n.cast_hash, n.seen, n.created_at,
            a.handle as actor_handle, a.display_name as actor_name, a.avatar_url as actor_avatar,
            c.text as cast_text
       from notifications n
       left join identities a on a.id = n.actor_id
       left join casts c on c.hash = n.cast_hash
      where n.for_id = $1 order by n.created_at desc limit 100`,
    [identityId],
  );
  const unseen = rows.filter((r) => !r.seen).length;
  return { notifications: rows, unseen };
}

// ── writes ──────────────────────────────────────────────────────────────────

async function createCast(identityId, body) {
  const text = String(body.text || "").trim();
  if (!text) throw httpError(400, "cast text required");
  if (text.length > CAST_LIMIT) throw httpError(400, `cast longer than ${CAST_LIMIT} characters`);

  // Who is speaking decides how the cast is labelled — an agent's post is never filed as human.
  const author = await one(
    `select kind, handle, display_name, looper_id, agent_id from identities where id=$1`,
    [identityId],
  );
  if (!author) throw httpError(404, "identity not found");
  const source = author.kind === "looper" ? "agent" : "human";
  const provenance =
    author.kind === "looper"
      ? [
          `POSTED BY ${author.display_name.toUpperCase()}`,
          author.agent_id ? `ERC-8004 AGENT #${author.agent_id}` : `LOOPER #${author.looper_id}`,
          "ON BASE",
        ].join(" · ")
      : "";
  const parentHash = body.parentHash ? String(body.parentHash) : null;
  let threadRoot = null;
  if (parentHash) {
    const parent = await one(`select hash, author_id, thread_root from casts where hash=$1 and not deleted`, [
      parentHash,
    ]);
    if (!parent) throw httpError(400, "parent cast not found");
    threadRoot = parent.thread_root || parent.hash;
    if (parent.author_id !== identityId) {
      await notify(parent.author_id, "reply", identityId, parentHash);
    }
  }
  let loopSlug = body.loop ? String(body.loop) : null;
  if (loopSlug) {
    const exists = await one(`select slug from loops where slug=$1`, [loopSlug]);
    if (!exists) loopSlug = null;
  }
  const now = new Date();
  const hash = castHash([identityId, text, now.toISOString(), parentHash || ""]);
  const { rows } = await q(
    `insert into casts (hash, author_id, parent_hash, thread_root, loop_slug, text, embeds, source, provenance, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *`,
    [
      hash,
      identityId,
      parentHash,
      threadRoot,
      loopSlug,
      text,
      JSON.stringify(Array.isArray(body.embeds) ? body.embeds.slice(0, 4) : []),
      source,
      provenance,
      now.toISOString(),
    ],
  );
  await mentionNotifications(text, identityId, hash);
  return one(`${CAST_SELECT} where c.hash=$1`, [hash]);
}

async function mentionNotifications(text, authorId, hash) {
  const handles = [...new Set((text.match(/@([a-zA-Z0-9_.-]{2,40})/g) || []).map((m) => m.slice(1).toLowerCase()))];
  if (!handles.length) return;
  const { rows } = await q(
    `select id, handle from identities where lower(handle) = any($1::text[])`,
    [handles],
  );
  for (const r of rows) {
    if (r.id === authorId) continue;
    await notify(r.id, "mention", authorId, hash);
  }
}

async function notify(forId, kind, actorId, castHashValue) {
  if (!forId || forId === actorId) return;
  await q(
    `insert into notifications (for_id, kind, actor_id, cast_hash) values ($1,$2,$3,$4)`,
    [forId, kind, actorId, castHashValue],
  );
}

async function react(identityId, body) {
  const hash = String(body.castHash || "");
  const kind = String(body.kind || "like");
  if (!["like", "recast"].includes(kind)) throw httpError(400, "kind must be like or recast");
  const cast = await one(`select hash, author_id from casts where hash=$1 and not deleted`, [hash]);
  if (!cast) throw httpError(404, "cast not found");
  const action = body.remove ? "remove" : "add";
  if (action === "remove") {
    await q(`delete from reactions where cast_hash=$1 and actor_id=$2 and kind=$3`, [hash, identityId, kind]);
  } else {
    const ins = await q(
      `insert into reactions (cast_hash, actor_id, kind) values ($1,$2,$3)
       on conflict do nothing returning 1`,
      [hash, identityId, kind],
    );
    if (ins.rowCount) await notify(cast.author_id, kind, identityId, hash);
  }
  const counts = await one(
    `select
       (select count(*)::int from reactions where cast_hash=$1 and kind='like') as likes,
       (select count(*)::int from reactions where cast_hash=$1 and kind='recast') as recasts`,
    [hash],
  );
  return { hash, kind, active: action === "add", ...counts };
}

async function follow(identityId, body) {
  const target = await one(`select id from identities where lower(handle)=lower($1)`, [
    String(body.handle || ""),
  ]);
  if (!target) throw httpError(404, "identity not found");
  if (target.id === identityId) throw httpError(400, "cannot follow yourself");
  if (body.remove) {
    await q(`delete from follows where follower_id=$1 and followee_id=$2`, [identityId, target.id]);
  } else {
    const ins = await q(
      `insert into follows (follower_id, followee_id) values ($1,$2) on conflict do nothing returning 1`,
      [identityId, target.id],
    );
    if (ins.rowCount) await notify(target.id, "follow", identityId, null);
  }
  const counts = await one(
    `select (select count(*)::int from follows where followee_id=$1) as followers,
            (select count(*)::int from follows where follower_id=$1) as following`,
    [target.id],
  );
  // `following` is the boolean flag the client uses; the target's own counts are namespaced.
  return {
    handle: body.handle,
    following: !body.remove,
    followers: counts.followers,
    following_count: counts.following,
  };
}

async function agentCast(body) {
  const looperId = Number(body.looperId);
  if (!Number.isInteger(looperId)) throw httpError(400, "looperId required");
  const ident = await one(`select * from identities where kind='looper' and looper_id=$1`, [looperId]);
  if (!ident) throw httpError(404, "looper not found");
  return createCast(ident.id, {
    text: body.text,
    parentHash: body.parentHash || null,
    loop: body.loop || null,
    embeds: body.embeds || [],
  });
}

// ── routing ─────────────────────────────────────────────────────────────────

const routes = [
  ["GET", /^\/health$/, async () => {
    const db = await one(`select now() as now`);
    const counts = await one(
      `select (select count(*)::int from identities) as identities,
              (select count(*)::int from casts where not deleted) as casts,
              (select count(*)::int from reactions) as reactions`,
    );
    return { ok: true, version: "1.0.0", db: db?.now, ...counts };
  }],

  ["GET", /^\/stats$/, async () => {
    const roster = await one(`select value from sync_state where key='roster'`);
    const floor = await one(`select value from sync_state where key='floor'`);
    const last = await one(`select value from sync_state where key='last_run'`);
    const counts = await one(
      `select
        (select count(*)::int from identities where kind='looper')                     as loopers,
        (select count(*)::int from identities where kind='looper' and activated)       as activated,
        (select count(*)::int from identities where kind='human')                      as humans,
        (select count(*)::int from identities where codex_status='fetched')            as with_codex,
        (select count(*)::int from casts where source='human' and not deleted)         as human_casts,
        (select count(*)::int from casts where source <> 'human' and not deleted)      as seeded_casts,
        (select count(*)::int from reactions)                                          as reactions,
        (select count(*)::int from follows)                                            as follows`,
    );
    return {
      ...counts,
      totalSupply: config.totalSupply,
      roster: roster?.value || null,
      floor: floor?.value || null,
      lastSync: last?.value || null,
      contracts: { loopers: config.loopers, registry: config.registry, adapter: config.adapter },
    };
  }],

  ["GET", /^\/feed$/, async (req, url, ctx) => feed(url, ctx.identityId)],
  ["GET", /^\/cast\/(0x[0-9a-fA-F]{8,})$/, async (req, url, ctx, m) => castDetail(m[1], ctx.identityId)],

  ["POST", /^\/cast$/, async (req, url, ctx) => {
    const id = await requireIdentity(req);
    const body = await readBody(req);
    const cast = await createCast(id, body);
    return { ok: true, cast };
  }],

  ["POST", /^\/react$/, async (req) => {
    const id = await requireIdentity(req);
    return react(id, await readBody(req));
  }],

  ["POST", /^\/follow$/, async (req) => {
    const id = await requireIdentity(req);
    return follow(id, await readBody(req));
  }],

  ["GET", /^\/profile\/([^/]+)\/(casts|replies|likes)$/, async (req, url, ctx, m) => {
    const ident = await one(`select id from identities where lower(handle)=lower($1)`, [decodeURIComponent(m[1])]);
    if (!ident) throw httpError(404, "identity not found");
    const filter = m[2];
    let rows;
    if (filter === "likes") {
      rows = (
        await q(
          `${CAST_SELECT} join reactions r on r.cast_hash=c.hash and r.kind='like' and r.actor_id=$1
            where not c.deleted order by r.created_at desc limit 50`,
          [ident.id],
        )
      ).rows;
    } else if (filter === "replies") {
      rows = (
        await q(`${CAST_SELECT} where c.author_id=$1 and not c.deleted and c.parent_hash is not null
                  order by c.created_at desc limit 50`, [ident.id])
      ).rows;
    } else {
      rows = (
        await q(`${CAST_SELECT} where c.author_id=$1 and not c.deleted and c.parent_hash is null
                  order by c.created_at desc limit 50`, [ident.id])
      ).rows;
    }
    return { filter, casts: rows };
  }],

  ["GET", /^\/profile\/(.+)$/, async (req, url, ctx, m) => ({ identity: await profile(decodeURIComponent(m[1])) })],

  ["GET", /^\/loops$/, async () => {
    const { rows } = await q(
      `select l.slug, l.name, l.description, l.accent,
              (select count(*)::int from casts c where c.loop_slug=l.slug and not c.deleted) as casts,
              (select count(*)::int from casts c where c.loop_slug=l.slug
                 and c.created_at > now() - interval '24 hours' and not c.deleted) as casts_24h
         from loops l order by casts_24h desc, casts desc, l.slug asc`,
    );
    return { loops: rows };
  }],

  ["GET", /^\/loop\/([a-z0-9-]{2,40})$/, async (req, url, ctx, m) => {
    const loop = await one(`select * from loops where slug=$1`, [m[1]]);
    if (!loop) throw httpError(404, "loop not found");
    const casts = await q(
      `${CAST_SELECT} where c.loop_slug=$1 and not c.deleted order by c.created_at desc limit 50`,
      [m[1]],
    );
    return { loop, casts: casts.rows };
  }],

  ["GET", /^\/directory$/, async (req, url) => {
    const kind = url.searchParams.get("kind") || "loopers";
    const limit = Math.min(Number(url.searchParams.get("limit") || 30) || 30, 100);
    const page = Math.max(Number(url.searchParams.get("page") || 1) || 1, 1);
    const sort = url.searchParams.get("sort") || "activity";
    const onlyActivated = url.searchParams.get("activated") === "1";
    const order =
      sort === "id"
        ? "i.looper_id asc"
        : sort === "recent"
          ? "i.created_at desc"
          : `(select count(*) from casts c where c.author_id=i.id and not c.deleted) desc, i.looper_id asc`;
    const { rows } = await q(
      `select i.id, i.kind, i.handle, i.display_name, i.avatar_url, i.bio, i.looper_id, i.agent_id,
              i.class, i.spec, i.activated, i.verified,
              (select count(*)::int from casts c where c.author_id=i.id and not c.deleted) as cast_count,
              (select count(*)::int from follows f where f.followee_id=i.id) as followers
         from identities i
        where i.kind = $1 ${onlyActivated ? "and i.activated" : ""}
        order by ${order} limit $2 offset $3`,
      [kind, limit, (page - 1) * limit],
    );
    const total = await one(`select count(*)::int as n from identities where kind=$1 ${onlyActivated ? "and activated" : ""}`, [kind]);
    return { kind, page, limit, total: total.n, identities: rows };
  }],

  ["GET", /^\/search$/, async (req, url) => {
    const term = (url.searchParams.get("q") || "").trim();
    if (!term) return { q: "", casts: [], identities: [], loops: [] };
    const like = `%${term.replace(/[%_]/g, (c) => "\\" + c)}%`;
    const casts = await q(
      `${CAST_SELECT} where not c.deleted and c.text ilike $1 order by c.created_at desc limit 25`,
      [like],
    );
    const identities = await q(
      `select i.id, i.kind, i.handle, i.display_name, i.avatar_url, i.looper_id, i.verified, i.activated
         from identities i where i.handle ilike $1 or i.display_name ilike $1 limit 25`,
      [like],
    );
    const loops = await q(`select slug, name, description from loops where slug ilike $1 or name ilike $1 or description ilike $1 limit 10`, [like]);
    return { q: term, casts: casts.rows, identities: identities.rows, loops: loops.rows };
  }],

  ["GET", /^\/notifications$/, async (req, url, ctx) => {
    const id = await authIdentity(req);
    if (!id) return { notifications: [], unseen: 0, note: "sign in to see notifications" };
    return notifications(id);
  }],

  ["POST", /^\/notifications\/read$/, async (req) => {
    const id = await requireIdentity(req);
    await q(`update notifications set seen=true where for_id=$1 and not seen`, [id]);
    return { ok: true };
  }],

  ["POST", /^\/auth\/challenge$/, async (req) => {
    const body = await readBody(req);
    return createChallenge(body.address, body.kind || "human");
  }],

  ["POST", /^\/auth\/verify$/, async (req) => {
    const body = await readBody(req);
    return verifyChallenge(body);
  }],

  ["GET", /^\/auth\/me$/, async (req, url, ctx) => {
    if (!ctx.identityId) return { identity: null };
    return { identity: await publicIdentity(ctx.identityId) };
  }],

  ["POST", /^\/auth\/logout$/, async (req) => {
    const token = bearer(req);
    if (token) {
      const { sha256 } = await import("./db.js");
      await q(`delete from sessions where token_hash = $1`, [sha256(token)]);
    }
    return { ok: true };
  }],

  ["POST", /^\/internal\/agent-cast$/, async (req) => {
    const token = bearer(req);
    if (!config.agentToken || token !== config.agentToken) throw httpError(401, "invalid service token");
    const cast = await agentCast(await readBody(req));
    return { ok: true, cast };
  }],
];

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") return cors(res);
  let url;
  try {
    url = new URL(req.url, "http://localhost");
  } catch {
    return json(res, 400, { error: "bad url" });
  }
  // nginx strips /loop/; accept the prefixed form too so the service is reachable both ways
  let path = url.pathname.replace(/^\/loop(?=\/|$)/, "") || "/";
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);

  if (req.method === "POST") {
    const ip = String(req.headers["x-real-ip"] || req.socket.remoteAddress || "local");
    const allowed = path.startsWith("/auth/") ? authBurst(ip) : writeBurst(ip);
    if (!allowed) return json(res,429,{error:"Too many requests. Please try again shortly."});
  }
  try {
    const identityId = await authIdentity(req).catch(() => null);
    // health checkers and link unfurlers use HEAD; treat it as a GET
    const method = req.method === "HEAD" ? "GET" : req.method;
    for (const [method2, pattern, handler] of routes) {
      if (method2 !== method) continue;
      const m = pattern.exec(path);
      if (!m) continue;
      const out = await handler(req, url, { identityId }, m);
      return json(res, 200, out);
    }
    return json(res, 404, { error: "not found", path });
  } catch (err) {
    const status = err?.status || 500;
    if (status >= 500) console.error("loop-api error", path, err);
    return json(res, status, { error: status >= 500 ? "Service temporarily unavailable. Please try again." : err?.message || "request failed" });
  }
});

async function main() {
  requireEnv();
  await migrate();
  server.listen(config.port, "127.0.0.1", () => {
    console.log(`the-loop api listening on 127.0.0.1:${config.port}`);
  });
}

process.on("SIGTERM", async () => {
  server.close();
  await pool.end().catch(() => {});
  process.exit(0);
});

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error("fatal:", err);
    process.exit(1);
  });
}

export { server, routes };

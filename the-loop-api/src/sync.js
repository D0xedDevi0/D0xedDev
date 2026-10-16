/**
 * Real-data sync for The Loop.
 *
 * Everything written here comes from a source we actually read:
 *   - Base RPC       : ownerOf / erc8004AgentIdByLooper / tokenBoundAccount / getAgentWallet
 *   - Helixa roster  : the activated-Looper snapshot (token ids + observed block)
 *   - Helixa listings: real OpenSea listing prices -> floor
 *   - codex URIs     : the ERC-8004 registration file of each activated Looper, when its
 *                      gateway still serves it. Unreachable codex is recorded as such and
 *                      never replaced with invented personality data.
 */
import { config } from "./config.js";
import { trustedSourceUrl } from "./sources.js";
import { one, q } from "./db.js";
import { readLooperPage, readAgentUri, readAgentWallet } from "./rpc.js";

const UA = "the-loop-sync/1.0 (+https://d0xeddev.com/the-loop)";

function log(...args) {
  console.log(new Date().toISOString(), ...args);
}

async function fetchJson(url, { timeout = 20_000, maxBytes = 400_000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    let target = trustedSourceUrl(url);
    let res;
    for (let redirects=0; redirects<5; redirects++) {
      res = await fetch(target, {redirect:"manual", signal:ctrl.signal, headers:{"user-agent":UA,accept:"application/json"}});
      if (res.status < 300 || res.status >= 400) break;
      const location=res.headers.get("location");
      await res.body?.cancel();
      if(!location)throw new Error("Metadata redirect missing location");
      target=trustedSourceUrl(new URL(location,target).href);
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const chunks=[];
    let bytes=0;
    for await (const chunk of res.body) {
      bytes += chunk.byteLength;
      if(bytes>maxBytes) { ctrl.abort(); throw new Error("Metadata response too large"); }
      chunks.push(Buffer.from(chunk));
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally {
    clearTimeout(timer);
  }
}

export async function syncRoster() {
  const roster = await fetchJson(config.rosterUrl);
  if (!Array.isArray(roster.token_ids)) throw new Error("roster missing token_ids");
  const ids = roster.token_ids.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
  await q(
    `insert into sync_state (key, value, updated_at) values ('roster', $1, now())
     on conflict (key) do update set value=$1, updated_at=now()`,
    [JSON.stringify({ ...roster, token_ids: undefined, ids: ids.length })],
  );
  log(`roster: ${ids.length} activated ids @ block ${roster.observed_block} (${roster.observed_at})`);
  return { ids, observedBlock: roster.observed_block, observedAt: roster.observed_at };
}

export async function syncFloor() {
  const data = await fetchJson(config.listingsUrl);
  const listed = (data.listings || [])
    .map((l) => Number(l.price?.amount))
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
  const floor = listed.length ? listed[0] : null;
  const value = { listed: listed.length, floorEth: floor, observedAt: data.observed_at || null };
  await q(
    `insert into sync_state (key, value, updated_at) values ('floor', $1, now())
     on conflict (key) do update set value=$1, updated_at=now()`,
    [JSON.stringify(value)],
  );
  log(`floor: ${listed.length} listed, floor ${floor} ETH`);
  return value;
}

async function upsertLooper(row, { rosterObservedAt = null } = {}) {
  const handle = `looper-${row.looperId}`;
  const avatar = `${config.artBase}/${row.looperId}.png`;
  const display = `Looper #${row.looperId}`;
  const meta = {
    tba: row.tba || null,
    roster_observed_at: rosterObservedAt,
    synced_at: new Date().toISOString(),
  };
  await q(
    `insert into identities (kind, handle, display_name, avatar_url, looper_id, owner, agent_id, meta, activated, verified)
     values ('looper',$1,$2,$3,$4,$5,$6,$7,$8,false)
     on conflict (looper_id) do update set
       display_name = case when identities.codex_status='fetched' then identities.display_name else excluded.display_name end,
       avatar_url   = excluded.avatar_url,
       owner        = excluded.owner,
       agent_id     = coalesce(excluded.agent_id, identities.agent_id),
       meta         = identities.meta || excluded.meta,
       activated    = identities.activated or excluded.activated`,
    [
      handle,
      display,
      avatar,
      row.looperId,
      row.owner,
      row.agentId || null,
      JSON.stringify(meta),
      Boolean(row.activated),
    ],
  );
}

/** Owners of activated Loopers become real "humans in the loop" identities. */
export async function syncOwnerHumans() {
  const { rows } = await q(
    `select lower(owner) as addr, count(*)::int as n,
            array_agg(looper_id order by looper_id) as ids
       from identities where kind='looper' and activated and owner is not null
      group by lower(owner)`,
  );
  let created = 0;
  for (const r of rows) {
    const base = r.addr.replace(/^0x/, "").slice(0, 6);
    const existing = await one(`select id from identities where kind='human' and lower(owner)=$1`, [r.addr]);
    if (existing) {
      await q(
        `update identities set meta = meta || jsonb_build_object('holdings', $2::int[]) where id=$1`,
        [existing.id, r.ids],
      );
      continue;
    }
    let handle = base;
    for (let i = 1; i < 50; i++) {
      const hit = await one(`select 1 from identities where handle=$1`, [handle]);
      if (!hit) break;
      handle = `${base}${i}`;
    }
    await q(
      `insert into identities (kind, handle, display_name, owner, activated, bio, meta)
       values ('human',$1,$2,$3,true,$4,$5) on conflict (handle) do nothing`,
      [
        handle,
        `Looper holder ${r.addr.slice(0, 6)}…${r.addr.slice(-4)}`,
        r.addr,
        `Human in the loop — ${r.n} activated Looper${r.n === 1 ? "" : "s"}.`,
        JSON.stringify({ holdings: r.ids }),
      ],
    );
    created++;
  }
  log(`humans: ${created} new holder identities (${rows.length} distinct owners of activated Loopers)`);
  return { owners: rows.length, created };
}

/**
 * Owners / agent ids / TBAs straight off the chain.
 * `activateOnly` restricts the pass to the roster (cheap refresh);
 * the full pass walks every minted Looper so the directory is complete.
 */
export async function syncChain({ from = 1, to = config.totalSupply, activatedIds = [], activateOnly = false } = {}) {
  const set = new Set(activatedIds.map(Number));
  const ids = [];
  if (activateOnly) {
    for (const id of set) ids.push(id);
  } else {
    for (let i = from; i <= to; i++) ids.push(i);
  }
  let done = 0;
  const failures = [];
  for (let i = 0; i < ids.length; i += config.ownerSyncBatch) {
    const page = ids.slice(i, i + config.ownerSyncBatch);
    let rows;
    try {
      rows = await readLooperPage(page);
    } catch (err) {
      failures.push({ page: `${page[0]}-${page[page.length - 1]}`, error: String(err).slice(0, 200) });
      continue;
    }
    for (const row of rows) {
      row.activated = set.has(row.looperId);
      if (row.ownerError || !row.owner) {
        failures.push({ looper: row.looperId, error: row.ownerError || "no owner" });
        continue;
      }
      await upsertLooper(row, { rosterObservedAt: null });
      done++;
    }
    if (i % (config.ownerSyncBatch * 10) === 0) log(`chain: ${done}/${ids.length}`);
  }
  await q(
    `insert into sync_state (key, value, updated_at) values ('chain', $1, now())
     on conflict (key) do update set value=$1, updated_at=now()`,
    [JSON.stringify({ scanned: done, requested: ids.length, failures: failures.slice(0, 50), at: new Date().toISOString() })],
  );
  log(`chain: ${done}/${ids.length} resolved, ${failures.length} failures`);
  return { scanned: done, requested: ids.length, failures };
}

function clean(v, max = 400) {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/\s+/g, " ").trim();
  return s ? s.slice(0, max) : null;
}

export function parseCodex(doc) {
  if (!doc || typeof doc !== "object") return null;
  // Two real schemas live on-chain: the canonical Loopers trait/class matrix
  // (agent_class / personality / selected_visual_traits) and the D0xed-authored
  // operator codex (class.primary / persona / loop). Parse both.
  const cls = doc.class && typeof doc.class === "object" ? doc.class : {};
  const persona = doc.persona && typeof doc.persona === "object" ? doc.persona : {};
  const pers = doc.personality && typeof doc.personality === "object" ? doc.personality : {};
  const lore = doc.lore && typeof doc.lore === "object" ? doc.lore : {};
  const activation = doc.activation && typeof doc.activation === "object" ? doc.activation : {};

  const visual = Array.isArray(doc.selected_visual_traits)
    ? doc.selected_visual_traits
        .filter((t) => t && t.trait && String(t.trait).toLowerCase() !== "none")
        .map((t) => ({ layer: clean(t.layer, 40), trait: clean(t.trait, 60) }))
        .slice(0, 16)
    : [];

  const asList = (v, max = 4) =>
    (Array.isArray(v) ? v : v ? [v] : []).map((x) => clean(x, 160)).filter(Boolean).slice(0, max);

  return {
    name: clean(doc.name, 120),
    alias: Array.isArray(doc.alias) ? doc.alias.map((a) => clean(a, 60)).filter(Boolean).slice(0, 3) : [],
    class: clean(doc.agent_class || cls.primary, 80),
    secondaryClass: clean(doc.secondary_class || cls.secondary, 80),
    spec: clean(doc.specialization || cls.specialization, 120),
    voice: clean(pers.voice || persona.voice, 200),
    traits: asList(pers.humor || persona.traits, 8),
    quirks: asList(pers.quirks, 4),
    values: asList(pers.values, 4),
    visualTraits: visual,
    riskTolerance: Number(pers.risk_tolerance ?? cls.risk_tolerance ?? NaN) || null,
    riskProfile: clean(pers.risk_profile, 40),
    autonomyLevel: Number(pers.autonomy_level ?? cls.autonomy_level ?? NaN) || null,
    autonomyProfile: clean(pers.autonomy_profile, 40),
    classScores: doc.class_scores && typeof doc.class_scores === "object" ? doc.class_scores : null,
    oneLiner: clean(persona.one_liner, 400),
    shortLore: clean(lore.short_lore, 500),
    longLore: clean(lore.long_lore, 900),
    origin: clean(lore.origin, 300),
    mission: clean(lore.mission_bias, 300),
    firstMissions: asList(activation.first_missions || activation.first_mission, 4),
    activationSeed: clean(activation.activation_seed, 60),
    loopSteps: Array.isArray(doc.loop) ? doc.loop.map((s) => clean(s, 40)).filter(Boolean).slice(0, 12) : [],
    services: Array.isArray(doc.services)
      ? doc.services
          .map((s) => ({ type: clean(s?.type, 40), url: clean(s?.url, 300), description: clean(s?.description, 200) }))
          .filter((s) => s.type || s.url)
          .slice(0, 6)
      : [],
  };
}

/** Pull the ERC-8004 registration file for each activated Looper, when its gateway still serves it. */
export async function syncCodex({ limit = 200, onlyMissing = true, concurrency = 4 } = {}) {
  const { rows } = await q(
    `select id, looper_id, agent_id, codex_status from identities
      where kind='looper' and activated and agent_id is not null
        ${onlyMissing ? "and codex_status = 'none'" : ""}
      order by agent_id asc limit $1`,
    [limit],
  );
  let fetched = 0;
  let unreachable = 0;
  const queue = [...rows];
  async function worker() {
    while (queue.length) {
      const row = queue.shift();
      let uri = null;
      try {
        uri = await readAgentUri(Number(row.agent_id));
      } catch (err) {
        await q(`update identities set codex_status='unreachable', codex_url=$2 where id=$1`, [
          row.id,
          null,
        ]);
        unreachable++;
        continue;
      }
      if (!uri || !/^https?:\/\//i.test(uri)) {
        await q(`update identities set codex_status='unreachable', codex_url=$2 where id=$1`, [row.id, uri || null]);
        unreachable++;
        continue;
      }
      try {
        const doc = await fetchJson(uri);
        const parsed = parseCodex(doc);
        const wallet = await readAgentWallet(Number(row.agent_id)).catch(() => null);
        await q(
          `update identities set codex_url=$2, codex_status='fetched',
              display_name = coalesce($3, display_name),
              class = $4, spec = $5, voice = $6, traits = $7,
              bio = $8, wallet = coalesce(nullif($9,'0x0000000000000000000000000000000000000000'), wallet),
              meta = meta || $10
            where id=$1`,
          [
            row.id,
            uri,
            parsed.name ? `${parsed.name} // Looper #${row.looper_id}` : null,
            parsed.class,
            parsed.spec,
            parsed.voice,
            JSON.stringify(
              [...(parsed.traits || []), ...(parsed.quirks || []), ...(parsed.values || [])].slice(0, 8),
            ),
            parsed.shortLore || parsed.oneLiner || parsed.origin || null,
            wallet ? String(wallet) : null,
            JSON.stringify({ codex: parsed }),
          ],
        );
        fetched++;
      } catch (err) {
        await q(`update identities set codex_status='unreachable', codex_url=$2 where id=$1`, [row.id, uri]);
        unreachable++;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
  log(`codex: ${fetched} fetched, ${unreachable} unreachable (of ${rows.length} attempted)`);
  return { attempted: rows.length, fetched, unreachable };
}

export async function syncAll({ full = false, codexLimit = 200 } = {}) {
  const started = Date.now();
  const roster = await syncRoster();
  const floor = await syncFloor().catch((err) => {
    log("floor sync failed:", String(err).slice(0, 160));
    return null;
  });
  const chain = await syncChain({ activatedIds: roster.ids, activateOnly: !full, to: config.totalSupply });
  await q(
    `update identities set activated=true where kind='looper' and looper_id = any($1::int[])`,
    [roster.ids],
  );
  const humans = await syncOwnerHumans();
  const codex = await syncCodex({ limit: codexLimit });
  const summary = {
    ms: Date.now() - started,
    roster: roster.ids.length,
    activatedBlock: roster.observedBlock,
    floor,
    chain,
    humans,
    codex,
  };
  await q(
    `insert into sync_state (key, value, updated_at) values ('last_run', $1, now())
     on conflict (key) do update set value=$1, updated_at=now()`,
    [JSON.stringify(summary)],
  );
  return summary;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const flags = new Set(process.argv.slice(2));
  const codexLimitArg = process.argv.find((a) => a.startsWith("--codex-limit="));
  const { migrate } = await import("./db.js");
  await migrate();
  const out = await syncAll({
    full: flags.has("--full"),
    codexLimit: codexLimitArg ? Number(codexLimitArg.split("=")[1]) : 200,
  });
  console.log(JSON.stringify(out, null, 2));
  process.exit(0);
}

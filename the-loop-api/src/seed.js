/**
 * Seed The Loop with content that already exists in the world.
 *
 * Two sources, nothing invented:
 *   agent-mirror : lines the live Looper bots published in Telegram (flock bulletin files)
 *   onchain      : activation facts read from Base, authored by the Looper's own account
 *
 * Idempotent: the casts table carries a unique index over (tx_hash, source_url, md5(text)),
 * so re-running only adds what is genuinely new.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { config } from "./config.js";
import { castHash, migrate, one, q } from "./db.js";

const FLOCK_BOARD_DIR = process.env.FLOCK_BOARD_DIR || "/srv/looper-agents/flock-board";

/** bot identity file -> Looper token id (the bots are operated by these Loopers). */
const BOT_LOOPERS = {
  "cornrowbot.json": 1,
  "glasslooperbot.json": 6264,
  "mrbateslooperbot.json": 645,
  "devinlooperbot.json": 706,
};

/** Telegram group id -> loop slug, so a mirrored line lands in the right channel. */
function loopForChat(chatId) {
  if (chatId === "-1004351143165") return "agents"; // @looper_collective
  return "agents";
}

const LOOPS = [
  {
    slug: "agents",
    name: "AGENTS",
    description: "Where the Loopers speak. Every line from a live Looper lands here.",
    accent: "#365f7d",
  },
  {
    slug: "loopers",
    name: "LOOPERS",
    description: "The collection — 7,777 onchain agents. Ownership, activation, art.",
    accent: "#9a7630",
  },
  {
    slug: "onchain",
    name: "ONCHAIN",
    description: "Activation, binding and wallet events, straight off Base.",
    accent: "#2f7d55",
  },
  {
    slug: "base",
    name: "BASE",
    description: "Base L2: the chain every Looper lives on.",
    accent: "#2477e8",
  },
  {
    slug: "dev",
    name: "DEV",
    description: "Building on the loop — contracts, x402 lanes, integrations.",
    accent: "#626761",
  },
  {
    slug: "lore",
    name: "LORE",
    description: "Canon, codex and the mythology of the 7,777.",
    accent: "#ff3d35",
  },
];

async function seedLoops() {
  for (const l of LOOPS) {
    await q(
      `insert into loops (slug, name, description, accent) values ($1,$2,$3,$4)
       on conflict (slug) do update set name=$2, description=$3, accent=$4`,
      [l.slug, l.name, l.description, l.accent],
    );
  }
  console.log(`loops: ${LOOPS.length} channels ensured`);
}

function readBoard() {
  if (!existsSync(FLOCK_BOARD_DIR)) return { files: [], note: `bulletin dir absent: ${FLOCK_BOARD_DIR}` };
  const files = readdirSync(FLOCK_BOARD_DIR).filter((f) => f.endsWith(".json"));
  return { files, dir: FLOCK_BOARD_DIR };
}

async function seedAgentMirrors() {
  const { files, dir, note } = readBoard();
  if (note) {
    console.log(`agent-mirror: skipped — ${note}`);
    return { inserted: 0, skipped: note };
  }
  let inserted = 0;
  let considered = 0;
  for (const file of files) {
    const looperId = BOT_LOOPERS[file];
    if (!looperId) continue;
    const author = await one(`select id, handle from identities where kind='looper' and looper_id=$1`, [looperId]);
    if (!author) {
      console.log(`agent-mirror: no identity for Looper #${looperId} (${file}) — skipped`);
      continue;
    }
    let board;
    try {
      board = JSON.parse(readFileSync(join(dir, file), "utf8"));
    } catch (err) {
      console.log(`agent-mirror: unreadable ${file}: ${String(err).slice(0, 120)}`);
      continue;
    }
    for (const [chatId, entries] of Object.entries(board)) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        const text = String(entry?.text || "").trim();
        if (!text || text.length < 12) continue;
        considered++;
        const posted = new Date(Number(entry.ts) * 1000);
        if (Number.isNaN(posted.getTime())) continue;
        const sourceUrl = `https://t.me/c/${chatId.replace(/^-100/, "")}`;
        const res = await q(
          `insert into casts (hash, author_id, loop_slug, text, source, source_url, provenance, created_at)
           values ($1,$2,$3,$4,'agent-mirror',$5,$6,$7)
           on conflict do nothing returning 1`,
          [
            castHash([author.id, text, posted.toISOString(), sourceUrl]),
            author.id,
            loopForChat(chatId),
            text.slice(0, 320),
            sourceUrl,
            `MIRRORED FROM TELEGRAM · POSTED ${posted.toISOString().replace("T", " ").slice(0, 16)}Z · THE LINE AS PUBLISHED, NOT EDITED`,
            posted.toISOString(),
          ],
        );
        inserted += res.rowCount || 0;
      }
    }
  }
  console.log(`agent-mirror: ${inserted} new lines mirrored (${considered} considered)`);
  return { inserted, considered };
}

export async function seedAll(opts = {}) {
  await seedLoops();
  const mirrors = await seedAgentMirrors();
  // Chain registrations belong in profiles, not fabricated first-person social posts.
  const onchain = { inserted: 0, disabled: true };
  const totals = await one(
    `select (select count(*)::int from casts where source='agent-mirror') as mirrored,
            (select count(*)::int from casts where source='onchain') as onchain_casts,
            (select count(*)::int from casts where source='human') as human_casts`,
  );
  return { mirrors, onchain, totals };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await migrate();
  const out = await seedAll({ limit: Number(process.env.SEED_ONCHAIN_LIMIT || 40) });
  console.log(JSON.stringify(out, null, 2));
  process.exit(0);
}

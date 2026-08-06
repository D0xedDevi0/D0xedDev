/**
 * Social Engine — Media Vibe Analyzer
 *
 * Turns an attached GIF / video / image on an X mention into a grounded,
 * Devio-ready textual read of WHAT it shows and HOW it feels, so the reply
 * generator can react to media like a human instead of punting to review.
 *
 * Design:
 *  - Self-contained. Download via Node stdlib (no `requests`/axios dependency).
 *  - Frame extraction + objective features via ffmpeg/ffprobe (already a
 *    dependency of the social engine). Static images are passed straight to
 *    feature analysis (single frame, no motion).
 *  - No vision-LLM dependency: we derive a *descriptive* read from objective
 *    signals (motion, brightness, palette, duration, aspect, cuts) plus the
 *    creator-supplied alt text, then map to a vibe taxonomy the persona
 *    reply layer understands. This keeps replies fast + $0 and avoids
 *    hallucinating specific dialogue/faces we cannot verify.
 *
 * Output contract (MediaVibeAnalysis) is consumed by:
 *  - mention-monitor.ts (fills ReplyQueueMediaItem.visualDescription / vibeTag)
 *  - reply-strategy.ts buildMediaContext (already renders visualDescription)
 *  - content-generator.ts generateReply (already consumes grounded media notes)
 */

import { execFile } from "child_process";
import { mkdir, writeFile, rm, readFile } from "fs/promises";
import { createWriteStream } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { promisify } from "util";
import { get as httpsGet } from "https";
import { get as httpGet } from "http";
import { URL } from "url";

const execFileAsync = promisify(execFile);

// ─── Types ────────────────────────────────────────────────────────────────────

export type MediaVibeKind = "photo" | "video" | "animated_gif" | "unknown";

export interface MediaVibeAnalysis {
  /** Kind of media we analyzed. */
  kind: MediaVibeKind;
  /** Short, persona-safe line describing what the media depicts / conveys. */
  visualDescription: string;
  /** One-line human-readable summary for logs / review queue context. */
  visualSummary: string;
  /** Taxonomy tag the reply layer can branch on. */
  vibeTag:
    | "hype"
    | "chaotic"
    | "wholesome"
    | "sigma"
    | "scam_warning"
    | "celebration"
    | "reaction"
    | "informative"
    | "neutral"
    | "unknown";
  /** 0..1 — how much the media moves (0 = still image). */
  motionScore: number;
  /** Mean luma 0..255. */
  brightness: number;
  /** Dominant hue family guess. */
  palette: string;
  /** Duration in seconds (0 for static). */
  durationSec: number;
  /** Width x Height. */
  dimensions: { width: number; height: number };
  /** Number of distinct shots detected (1 = single continuous take). */
  shots: number;
  /** Whether the animation loops seamlessly. */
  isLoop: boolean;
  /** Best-effort download URL that was actually analyzed. */
  analyzedUrl?: string;
  /** True when we fell back to alt text only (no frame analysis possible). */
  altTextOnly: boolean;
  /** Non-fatal notes (e.g. "no alt text", "download blocked"). */
  notes: string[];
}

// ─── Config ───────────────────────────────────────────────────────────────────

const DOWNLOAD_TIMEOUT_MS = 20_000;
const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024; // 25 MB cap
const FRAME_RATE = 4; // fps sampled for contact sheet

// ─── Download ──────────────────────────────────────────────────────────────────

function pickDownloadUrl(candidates: Array<string | undefined>): string | undefined {
  for (const c of candidates) {
    if (typeof c === "string" && /^https?:\/\//i.test(c.trim())) return c.trim();
  }
  return undefined;
}

async function downloadFile(url: string, dest: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    let getter: typeof httpsGet;
    try {
      const parsed = new URL(url);
      getter = parsed.protocol === "http:" ? httpGet : httpsGet;
    } catch {
      reject(new Error(`Invalid media URL: ${url}`));
      return;
    }

    const req = getter(
      url,
      {
        headers: {
          // X/twitter media + most CDNs serve better with a browser UA.
          "User-Agent":
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
          Accept: "image/avif,image/webp,image/png,image/*,*/*;q=0.8",
        },
        timeout: DOWNLOAD_TIMEOUT_MS,
      },
      (res) => {
        // Follow a single redirect (common for X t.co media links).
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          res.resume();
          downloadFile(res.headers.location, dest)
            .then(resolve)
            .catch(reject);
          return;
        }
        if (!res.statusCode || res.statusCode >= 400) {
          res.resume();
          reject(new Error(`Media download HTTP ${res.statusCode}`));
          return;
        }
        const out = createWriteStream(dest);
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_DOWNLOAD_BYTES) {
            res.destroy();
            out.destroy();
            reject(new Error("Media exceeds 25MB download cap"));
          }
        });
        res.pipe(out);
        out.on("finish", () => resolve());
        out.on("error", reject);
      },
    );
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("Media download timed out"));
    });
    req.on("error", reject);
  });
}

// ─── ffprobe facts ──────────────────────────────────────────────────────────────

interface MediaFacts {
  width: number;
  height: number;
  durationSec: number;
  isImage: boolean;
  hasVideoStream: boolean;
}

async function probeMedia(path: string): Promise<MediaFacts> {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v",
    "quiet",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    path,
  ]);
  const info = JSON.parse(stdout) as {
    streams?: Array<{
      codec_type?: string;
      width?: number;
      height?: number;
      nb_frames?: string;
      duration?: string;
    }>;
    format?: { duration?: string };
  };

  const videoStream = (info.streams ?? []).find(
    (s) => s.codec_type === "video",
  );
  const imageStream = (info.streams ?? []).find(
    (s) => s.codec_type === "video" && (s.width ?? 0) > 0,
  );
  const isImage =
    !videoStream ||
    (info.streams ?? []).every((s) => s.codec_type !== "video" || !s.duration);

  return {
    width: videoStream?.width ?? imageStream?.width ?? 0,
    height: videoStream?.height ?? imageStream?.height ?? 0,
    durationSec: Number(info.format?.duration ?? videoStream?.duration ?? 0) || 0,
    isImage,
    hasVideoStream: Boolean(videoStream),
  };
}

// ─── Frame extraction ───────────────────────────────────────────────────────────

async function extractFrames(
  mediaPath: string,
  outDir: string,
  facts: MediaFacts,
): Promise<string[]> {
  await mkdir(outDir, { recursive: true });
  if (facts.isImage) {
    const single = join(outDir, "frame_0001.png");
    await execFileAsync("ffmpeg", [
      "-y",
      "-i",
      mediaPath,
      "-frames:v",
      "1",
      single,
    ]).catch(() => {});
    return [single];
  }
  const fps = Math.max(1, Math.min(FRAME_RATE, 8));
  await execFileAsync("ffmpeg", [
    "-y",
    "-i",
    mediaPath,
    "-vf",
    `fps=${fps}`,
    "-frames:v",
    "20",
    join(outDir, "frame_%04d.png"),
  ]).catch(() => {});
  const fs = await import("fs");
  return fs
    .readdirSync(outDir)
    .filter((f) => f.startsWith("frame_") && f.endsWith(".png"))
    .sort()
    .map((f) => join(outDir, f));
}

// ─── Objective feature analysis (pure Node, PNG decoded via zlib) ───────────────

interface FrameFeatures {
  brightness: number; // mean luma 0..255
  topColors: Array<{ r: number; g: number; b: number; share: number }>;
}

/**
 * Minimal PNG decoder for our own ffmpeg-produced truecolor/RGBA PNGs.
 * We only need a downsampled pixel sample — exact decode correctness is not
 * critical for vibe heuristics, but we handle the common filters.
 */
async function analyzePng(path: string): Promise<FrameFeatures> {
  const buf = await readFile(path);
  // Validate PNG signature.
  if (buf.length < 33 || buf.toString("ascii", 1, 4) !== "PNG") {
    return { brightness: 0, topColors: [] };
  }
  // Parse IHDR.
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colorType = buf[25];
  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    return { brightness: 0, topColors: [] };
  }
  const channels = colorType === 6 ? 4 : 3;

  // Collect IDAT chunks.
  const idat: Buffer[] = [];
  let off = 8;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("ascii", off + 4, off + 8);
    if (type === "IEND") break;
    if (type === "IDAT") {
      idat.push(buf.subarray(off + 8, off + 8 + len));
    }
    off += 12 + len;
  }
  const zlib = await import("zlib");
  const raw = zlib.inflateSync(Buffer.concat(idat));

  const stride = width * channels;
  const samples = Math.min(4000, width * height);
  const stepX = Math.max(1, Math.floor(width / 64));
  const stepY = Math.max(1, Math.floor(height / 64));
  let sumLuma = 0;
  let count = 0;
  const bucket = new Map<string, { r: number; g: number; b: number; n: number }>();

  for (let y = 0; y < height; y += stepY) {
    let prev = Buffer.alloc(stride);
    const rowStart = y * (stride + 1) + 1;
    const row = raw.subarray(rowStart, rowStart + stride);
    const out = Buffer.alloc(stride);
    const filter = raw[rowStart - 1];
    for (let x = 0; x < stride; x++) {
      const rawByte = row[x];
      const a = x >= channels ? out[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let val: number;
      switch (filter) {
        case 0: val = rawByte; break;
        case 1: val = rawByte + a; break;
        case 2: val = rawByte + b; break;
        case 3: val = rawByte + ((a + b) >> 1); break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          val = rawByte + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          break;
        }
        default: val = rawByte;
      }
      out[x] = val & 0xff;
    }
    prev = out;
    if (y % stepY !== 0) continue;
    for (let x = 0; x < width; x += stepX) {
      const i = x * channels;
      const r = out[i];
      const g = out[i + 1];
      const b = out[i + 2];
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sumLuma += luma;
      count++;
      // Quantize to 32-step buckets to keep palette stable.
      const key = `${r & 0xe0},${g & 0xe0},${b & 0xe0}`;
      const e = bucket.get(key) ?? { r: 0, g: 0, b: 0, n: 0 };
      e.r += r; e.g += g; e.b += b; e.n++;
      bucket.set(key, e);
    }
    if (count >= samples) break;
  }

  const topColors = Array.from(bucket.values())
    .map((e) => ({
      r: Math.round(e.r / e.n),
      g: Math.round(e.g / e.n),
      b: Math.round(e.b / e.n),
      share: e.n / count,
    }))
    .sort((a, b) => b.share - a.share)
    .slice(0, 4);

  return {
    brightness: count ? sumLuma / count : 0,
    topColors,
  };
}

function paletteName(topColors: FrameFeatures["topColors"]): string {
  if (topColors.length === 0) return "unknown";
  const c = topColors[0];
  const { r, g, b } = c;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max < 40) return "near-black / dark";
  if (min > 200) return "bright / white";
  if (max - min < 30) {
    if (r > g && r > b) return "warm / red-ish";
    if (g >= r && g >= b) return "greenish";
    if (b >= r && b >= g) return "bluish";
    return "neutral gray";
  }
  if (b > r && b > g) return "blue / cyan";
  if (r > g && r > b) return "red / orange";
  if (g > r && g > b) return "green";
  return "mixed / colorful";
}

// ─── Motion + shot detection (cheap frame-diff on sampled frames) ──────────────

async function computeMotion(
  frames: string[],
  facts: MediaFacts,
): Promise<{ motionScore: number; shots: number }> {
  if (frames.length < 2) return { motionScore: 0, shots: 1 };
  let diffSum = 0;
  let diffCount = 0;
  let shots = 1;
  let lastBigJump = false;
  for (let i = 1; i < frames.length; i++) {
    const a = await analyzePng(frames[i - 1]);
    const b = await analyzePng(frames[i]);
    const d = Math.abs(a.brightness - b.brightness) / 255;
    diffSum += d;
    diffCount++;
    // A large luma delta vs neighbours suggests a cut.
    if (d > 0.25 && !lastBigJump) {
      shots++;
      lastBigJump = true;
    } else if (d <= 0.25) {
      lastBigJump = false;
    }
  }
  const avg = diffCount ? diffSum / diffCount : 0;
  return { motionScore: Math.min(1, avg * 3), shots };
}

// ─── Vibe mapping (objective → grounded description + tag) ─────────────────────

function mapVibe(
  facts: MediaFacts,
  motion: number,
  brightness: number,
  palette: string,
  altText?: string,
): { visualDescription: string; vibeTag: MediaVibeAnalysis["vibeTag"]; summary: string } {
  const dur = facts.durationSec;
  const isGif = !facts.isImage && dur > 0 && dur < 12;
  const isVideo = !facts.isImage && dur >= 12;
  const medium = facts.isImage
    ? "image"
    : isGif
      ? "GIF"
      : isVideo
        ? "video"
        : "clip";

  // Grounded, cautious description — never invent specific faces/dialogue.
  const motionWord =
    motion > 0.5 ? "fast-paced" : motion > 0.18 ? "animated" : motion > 0.05 ? "subtly moving" : "still";
  const toneWord =
    brightness < 50 ? "dark, cinematic" : brightness > 180 ? "bright" : "balanced-lit";
  const base = `${motionWord} ${medium} (${palette}, ${toneWord}${dur ? `, ${dur.toFixed(1)}s` : ""})`;

  let vibeTag: MediaVibeAnalysis["vibeTag"] = "neutral";
  let vibe: string;

  if (altText && altText.trim()) {
    // Creator-supplied meaning wins when present.
    vibe = `shows: ${altText.trim().slice(0, 160)}`;
    vibeTag = inferTagFromAlt(altText);
  } else if (facts.isImage) {
    vibe = `${base}; no alt text — reacting to the visual mood, not specific content`;
    vibeTag = "reaction";
  } else if (motion > 0.5) {
    vibe = `${base}; high-energy reaction clip`;
    vibeTag = "hype";
  } else if (motion > 0.18) {
    vibe = `${base}; expressive gesture / reaction`;
    vibeTag = "reaction";
  } else if (motion > 0.05) {
    vibe = `${base}; slow, deliberate expression shift`;
    vibeTag = "sigma";
  } else {
    vibe = `${base}; minimal motion`;
    vibeTag = "neutral";
  }

  return { visualDescription: vibe, vibeTag, summary: base };
}

function inferTagFromAlt(alt: string): MediaVibeAnalysis["vibeTag"] {
  const t = alt.toLowerCase();
  if (/(scam|rug|fraud|warning|alert|honeypot)/.test(t)) return "scam_warning";
  if (/(sigma|smirk|boss|alpha|confident)/.test(t)) return "sigma";
  if (/(\bgm\b|\bgn\b|wagmi|love|thanks|based|fire|bullish|awesome)/.test(t)) return "wholesome";
  if (/(celebrat|win|moon|pump|gains|congrats)/.test(t)) return "celebration";
  if (/(chaos|explode|mind blown|wtf|insane)/.test(t)) return "chaotic";
  if (/(tutorial|how to|explainer|guide|chart|data)/.test(t)) return "informative";
  if (/(hype|let's go|lfg|bull)/.test(t)) return "hype";
  return "reaction";
}

// ─── Public API ────────────────────────────────────────────────────────────────

export interface AnalyzeMediaInput {
  kind?: MediaVibeKind;
  /** Direct media URL (mp4/gif/jpg/png) or X t.co redirect. */
  url?: string;
  /** X preview/thumbnail URL (used as fallback when url is absent). */
  previewImageUrl?: string;
  /** Local filesystem path to the media (bypasses download; used for tests / pre-cached media). */
  localPath?: string;
  /** Creator alt text, if the API supplied any. */
  altText?: string;
  /** Optional working dir for temp frames (defaults to a unique tmp dir). */
  workDir?: string;
  /** Skip the network download (e.g. sandbox) and only use alt text. */
  offline?: boolean;
}

/**
 * Analyze a mention's media into a grounded vibe read.
 * Always returns a usable MediaVibeAnalysis (never throws) — degrades to
 * altTextOnly when download/ffmpeg are unavailable so the monitor can still
 * queue a review item rather than crashing.
 */
export async function analyzeMediaVibe(
  input: AnalyzeMediaInput,
): Promise<MediaVibeAnalysis> {
  const notes: string[] = [];
  const kind: MediaVibeKind = input.kind ?? "unknown";
  const url = pickDownloadUrl([input.url, input.previewImageUrl]);

  if ((!url && !input.localPath) || input.offline) {
    notes.push(input.offline ? "offline mode (no download)" : "no usable media URL");
    if (input.altText?.trim()) {
      const tag = inferTagFromAlt(input.altText);
      return {
        kind,
        visualDescription: `alt text: ${input.altText.trim().slice(0, 160)}`,
        visualSummary: "alt-text only (no frame analysis)",
        vibeTag: tag,
        motionScore: 0,
        brightness: 0,
        palette: "unknown",
        durationSec: 0,
        dimensions: { width: 0, height: 0 },
        shots: 1,
        isLoop: false,
        analyzedUrl: url,
        altTextOnly: true,
        notes,
      };
    }
    return {
      kind,
      visualDescription: "media attached but no frame or alt-text analysis available",
      visualSummary: "unanalyzable media",
      vibeTag: "unknown",
      motionScore: 0,
      brightness: 0,
      palette: "unknown",
      durationSec: 0,
      dimensions: { width: 0, height: 0 },
      shots: 1,
      isLoop: false,
      analyzedUrl: url,
      altTextOnly: false,
      notes,
    };
  }

  const workDir =
    input.workDir ?? join(tmpdir(), `media-vibe-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const mediaPath = join(workDir, "media.bin");
  if (input.localPath) {
    // Use a local file directly (tests / pre-cached media) — no network.
    await mkdir(workDir, { recursive: true });
    await writeFile(mediaPath, await readFile(input.localPath));
  } else {
    try {
      await mkdir(workDir, { recursive: true });
      await downloadFile(url, mediaPath);
    } catch (err) {
      notes.push(`download failed: ${(err as Error).message}`);
      if (input.altText?.trim()) {
        return {
          kind,
          visualDescription: `alt text: ${input.altText.trim().slice(0, 160)}`,
          visualSummary: "alt-text only (download failed)",
          vibeTag: inferTagFromAlt(input.altText),
          motionScore: 0,
          brightness: 0,
          palette: "unknown",
          durationSec: 0,
          dimensions: { width: 0, height: 0 },
          shots: 1,
          isLoop: false,
          analyzedUrl: url,
          altTextOnly: true,
          notes,
        };
      }
      return {
        kind,
        visualDescription: "media attached but download/analysis failed",
        visualSummary: "analysis failed",
        vibeTag: "unknown",
        motionScore: 0,
        brightness: 0,
        palette: "unknown",
        durationSec: 0,
        dimensions: { width: 0, height: 0 },
        shots: 1,
        isLoop: false,
        analyzedUrl: url,
        altTextOnly: false,
        notes,
      };
    }
  }

  let facts: MediaFacts;
  try {
    facts = await probeMedia(mediaPath);
  } catch (err) {
    notes.push(`probe failed: ${(err as Error).message}`);
    return {
      kind,
      visualDescription: input.altText?.trim()
        ? `alt text: ${input.altText.trim().slice(0, 160)}`
        : "media attached but probe failed",
      visualSummary: "probe failed",
      vibeTag: input.altText?.trim() ? inferTagFromAlt(input.altText) : "unknown",
      motionScore: 0,
      brightness: 0,
      palette: "unknown",
      durationSec: 0,
      dimensions: { width: 0, height: 0 },
      shots: 1,
      isLoop: false,
      analyzedUrl: url,
      altTextOnly: Boolean(input.altText?.trim()),
      notes,
    };
  }

  const frames = await extractFrames(mediaPath, join(workDir, "frames"), facts);
  const first = frames[0];
  const feat = first ? await analyzePng(first) : { brightness: 0, topColors: [] as any[] };
  const motion = await computeMotion(frames, facts);
  const palette = paletteName(feat.topColors);
  const mapped = mapVibe(
    facts,
    motion.motionScore,
    feat.brightness,
    palette,
    input.altText,
  );

  // Loops are common for GIFs served by X as short clips; we can't truly detect
  // seamless loop without frame comparison, so assume loop for short GIFs.
  const isLoop = !facts.isImage && facts.durationSec > 0 && facts.durationSec < 8;

  return {
    kind: facts.isImage ? "photo" : kind === "animated_gif" ? "animated_gif" : kind === "video" ? "video" : "unknown",
    visualDescription: mapped.visualDescription,
    visualSummary: mapped.summary,
    vibeTag: mapped.vibeTag,
    motionScore: motion.motionScore,
    brightness: Math.round(feat.brightness * 10) / 10,
    palette,
    durationSec: Math.round(facts.durationSec * 100) / 100,
    dimensions: { width: facts.width, height: facts.height },
    shots: motion.shots,
    isLoop,
    analyzedUrl: url,
    altTextOnly: false,
    notes,
  };
}

// Allow standalone smoke run: tsx media-vibe-analyzer.ts <url|localPath> [altText]
const isMain = (() => {
  try {
    return process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
  } catch {
    return false;
  }
})();
if (isMain) {
  const argUrl = process.argv[2];
  const argAlt = process.argv[3];
  if (!argUrl) {
    console.error("usage: tsx media-vibe-analyzer.ts <media-url> [altText]");
    process.exit(2);
  }
  const fs = await import("fs");
  const isLocal = fs.existsSync(argUrl);
  analyzeMediaVibe(isLocal ? { localPath: argUrl, altText: argAlt } : { url: argUrl, altText: argAlt })
    .then((r) => {
      console.log(JSON.stringify(r, null, 2));
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}

export const MEBIBYTE = 1024 * 1024;

// Telegram cloud users can send much larger files manually, but normal bots using
// the public Bot API are constrained to ~50 MB uploads. Keep a small safety
// margin so generated previews stay under the hard edge after muxing metadata.
export const TELEGRAM_BOT_UPLOAD_LIMIT_BYTES = 50 * MEBIBYTE;
export const TELEGRAM_BOT_SAFE_UPLOAD_BYTES = 48 * MEBIBYTE;

const DEFAULT_PREVIEW_SECONDS = 75;
const MAX_PREVIEW_SECONDS = 90;
const DEFAULT_PREVIEW_HEIGHT = 720;
const DEFAULT_PREVIEW_AUDIO_KBPS = 96;
const MIN_PREVIEW_VIDEO_KBPS = 900;
const MAX_PREVIEW_VIDEO_KBPS = 1800;

export interface TelegramVideoDeliveryInput {
  filename: string;
  fileSizeBytes: number;
  durationSeconds: number;
}

export interface TelegramVideoAssetPlan {
  kind: "original" | "preview";
  filename: string;
  maxBytes: number;
  durationSeconds: number;
  videoBitrateKbps?: number;
  audioBitrateKbps?: number;
  height?: number;
}

export interface TelegramVideoDeliveryPlan {
  canSendOriginalToTelegram: boolean;
  originalBytes: number;
  originalHumanSize: string;
  telegramLimitHumanSize: string;
  primaryTelegramAsset: TelegramVideoAssetPlan;
  requiredActions: string[];
  notes: string[];
}

export interface TelegramPreviewCommandInput {
  inputPath: string;
  outputPath: string;
  durationSeconds: number;
  videoBitrateKbps: number;
  audioBitrateKbps: number;
  height?: number;
  startSeconds?: number;
}

export function planTelegramVideoDelivery(
  input: TelegramVideoDeliveryInput,
): TelegramVideoDeliveryPlan {
  if (!Number.isFinite(input.fileSizeBytes) || input.fileSizeBytes < 0) {
    throw new Error("fileSizeBytes must be a non-negative finite number");
  }
  if (!Number.isFinite(input.durationSeconds) || input.durationSeconds <= 0) {
    throw new Error("durationSeconds must be a positive finite number");
  }

  const telegramLimitHumanSize = "50 MB";
  const originalHumanSize = formatBytes(input.fileSizeBytes);

  if (input.fileSizeBytes <= TELEGRAM_BOT_SAFE_UPLOAD_BYTES) {
    return {
      canSendOriginalToTelegram: true,
      originalBytes: input.fileSizeBytes,
      originalHumanSize,
      telegramLimitHumanSize,
      primaryTelegramAsset: {
        kind: "original",
        filename: input.filename,
        maxBytes: TELEGRAM_BOT_SAFE_UPLOAD_BYTES,
        durationSeconds: input.durationSeconds,
      },
      requiredActions: ["send-original"],
      notes: [
        `Original is ${originalHumanSize}, below the conservative Telegram bot upload cap of ${formatBytes(TELEGRAM_BOT_SAFE_UPLOAD_BYTES)}.`,
      ],
    };
  }

  const durationSeconds = choosePreviewDuration(input.durationSeconds);
  const audioBitrateKbps = DEFAULT_PREVIEW_AUDIO_KBPS;
  const videoBitrateKbps = choosePreviewVideoBitrate(
    durationSeconds,
    audioBitrateKbps,
  );
  const previewName = toPreviewFilename(input.filename);
  const notes = [
    `Original is ${originalHumanSize}, above the normal Telegram Bot API 50 MB upload limit.`,
    `Keep Telegram delivery to a ${durationSeconds}s H.264/AAC preview under ${formatBytes(TELEGRAM_BOT_SAFE_UPLOAD_BYTES)} and attach the YouTube/CDN link for the master.`,
  ];

  if (input.durationSeconds > MAX_PREVIEW_SECONDS) {
    notes.push(
      "For long-form music videos, use a highlight preview instead of crushing the full runtime into an unreadable low-bitrate file.",
    );
  }

  return {
    canSendOriginalToTelegram: false,
    originalBytes: input.fileSizeBytes,
    originalHumanSize,
    telegramLimitHumanSize,
    primaryTelegramAsset: {
      kind: "preview",
      filename: previewName,
      maxBytes: TELEGRAM_BOT_SAFE_UPLOAD_BYTES,
      durationSeconds,
      videoBitrateKbps,
      audioBitrateKbps,
      height: DEFAULT_PREVIEW_HEIGHT,
    },
    requiredActions: [
      "render-telegram-preview",
      "publish-master-to-cdn-or-youtube",
      "send-preview-plus-link",
    ],
    notes,
  };
}

export function choosePreviewDuration(totalDurationSeconds: number): number {
  if (totalDurationSeconds <= MAX_PREVIEW_SECONDS)
    return Math.ceil(totalDurationSeconds);
  return Math.min(DEFAULT_PREVIEW_SECONDS, MAX_PREVIEW_SECONDS);
}

export function choosePreviewVideoBitrate(
  durationSeconds: number,
  audioBitrateKbps = DEFAULT_PREVIEW_AUDIO_KBPS,
): number {
  // KB approximation is fine for a planning helper; keep enough mux/metadata headroom.
  const budgetKilobits = (TELEGRAM_BOT_SAFE_UPLOAD_BYTES * 8) / 1000;
  const budgetKbps = Math.floor(budgetKilobits / Math.max(1, durationSeconds));
  return clamp(
    budgetKbps - audioBitrateKbps - 128,
    MIN_PREVIEW_VIDEO_KBPS,
    MAX_PREVIEW_VIDEO_KBPS,
  );
}

export function buildTelegramPreviewCommand(
  input: TelegramPreviewCommandInput,
): string {
  const height = input.height || DEFAULT_PREVIEW_HEIGHT;
  const start =
    input.startSeconds && input.startSeconds > 0
      ? ` -ss ${Math.floor(input.startSeconds)}`
      : "";
  return [
    "ffmpeg",
    "-y",
    start.trim(),
    "-i",
    shellQuote(input.inputPath),
    "-t",
    String(Math.ceil(input.durationSeconds)),
    "-vf",
    shellQuote(`scale=-2:${height}`),
    "-c:v libx264",
    "-preset veryfast",
    "-profile:v high",
    "-pix_fmt yuv420p",
    "-b:v",
    `${Math.floor(input.videoBitrateKbps)}k`,
    "-maxrate",
    `${Math.floor(input.videoBitrateKbps)}k`,
    "-bufsize",
    `${Math.floor(input.videoBitrateKbps * 2)}k`,
    "-c:a aac",
    "-b:a",
    `${Math.floor(input.audioBitrateKbps)}k`,
    "-movflags +faststart",
    shellQuote(input.outputPath),
  ]
    .filter(Boolean)
    .join(" ");
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KiB", "MiB", "GiB", "TiB"];
  let value = bytes / 1024;
  for (let i = 0; i < units.length; i += 1) {
    if (value < 1024 || i === units.length - 1)
      return `${value.toFixed(1)} ${units[i]}`;
    value /= 1024;
  }
  return `${bytes} B`;
}

function toPreviewFilename(filename: string): string {
  const trimmed = filename.trim() || "video.mp4";
  const withoutExt = trimmed.replace(/\.[^.]+$/, "");
  return `${withoutExt}.telegram-preview.mp4`;
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

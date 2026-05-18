# Phase 4 Media Workflow — Large YouTube / Music-Video Assets

Date: 2026-05-18
Status: implemented as a planning + operator workflow slice

## Problem

Telegram is great for fast review loops, but it is the wrong canonical home for full-resolution YouTube/music-video masters. Normal Telegram bot delivery through the public Bot API has a ~50 MB upload ceiling; our Hermes `MEDIA:/path/to/file` path uses bot/platform adapters, so full 1080p/4K music videos can silently become too large for reliable Telegram delivery.

## Decision

Use a two-asset delivery model:

1. **Master asset** — YouTube/CDN/archive deliverable.
   - Full-length H.264/AAC MP4.
   - YouTube-ready 16:9, normally 1080p+ when render time allows.
   - Stored outside Telegram: YouTube Studio, CDN/link, Drive, or local archive path.
   - Verified with `ffprobe`, preview frames, file size, and SHA-256.
2. **Telegram review asset** — lightweight native preview.
   - H.264/AAC MP4 with `-movflags +faststart`.
   - Conservative max: 48 MiB, leaving headroom under the ~50 MB bot upload limit.
   - Default preview window: 75s; hard cap: 90s.
   - 720p target for mobile readability.
   - Sent with the master link/path and checksum metadata.

If the original MP4 is <= 48 MiB, it can be sent directly to Telegram as the original. If it is larger, send the Telegram preview plus the master URL/path.

## Implemented helper

Files:

- `scripts/media-delivery-plan.ts`
- `scripts/test-media-delivery-plan.ts`

The helper encodes the delivery policy in code so future agents do not guess.

Core exports:

- `planTelegramVideoDelivery({ filename, fileSizeBytes, durationSeconds })`
- `buildTelegramPreviewCommand({ inputPath, outputPath, durationSeconds, videoBitrateKbps, audioBitrateKbps, height })`
- `TELEGRAM_BOT_SAFE_UPLOAD_BYTES` = 48 MiB

Run checks:

```bash
npx tsx scripts/test-media-delivery-plan.ts
```

## Operator workflow

### 1. Render the master

Use the visualizer workflow from the `ascii-video` skill when applicable:

- `references/suno-lyric-visualizer.md`
- `references/devio-brand-lockup-visualizer.md`

Master requirements:

- MP4 container.
- H.264 video (`libx264`) and AAC audio.
- `-pix_fmt yuv420p` for broad playback.
- `-movflags +faststart` for web playback.
- 16:9 landscape for YouTube unless a specific platform asks otherwise.
- Brand-first D0xedDev / DEVIO visual identity: dark navy/black, Base blue `#0052ff`, cyan glow, readable lyrics/callouts.

### 2. Inspect the master

```bash
ffprobe -v error \
  -show_entries format=duration,size,bit_rate \
  -show_streams \
  -of json \
  /path/to/master.mp4

sha256sum /path/to/master.mp4
```

Use the duration + size with the planner. If the master is above 48 MiB, do not try to ship it through Telegram bot delivery.

### 3. Render the Telegram preview when needed

The planner returns a safe preview duration/bitrate. Example shape:

```bash
ffmpeg -y \
  -i /path/to/master.mp4 \
  -t 75 \
  -vf scale=-2:720 \
  -c:v libx264 \
  -preset veryfast \
  -profile:v high \
  -pix_fmt yuv420p \
  -b:v 1400k \
  -maxrate 1400k \
  -bufsize 2800k \
  -c:a aac \
  -b:a 96k \
  -movflags +faststart \
  /path/to/master.telegram-preview.mp4
```

For long-form assets, choose the strongest highlight window rather than compressing the entire runtime into a muddy 50 MB file.

### 4. QA before sending

Required checks:

- `ffprobe` confirms video stream and audio stream exist.
- Preview file is <= 48 MiB.
- Generate at least one preview frame from the hook/drop and inspect visually.
- Confirm no clipped text, no unreadable lyrics, no unsafe margins, and D0xedDev / DEVIO branding is obvious at mobile size.
- Compute SHA-256 for master and preview.

### 5. Deliver

Telegram message should include:

- Native `MEDIA:/absolute/path/to/telegram-preview.mp4` for the preview, or the original only if <= 48 MiB.
- Master URL/path for full-resolution review/download.
- Master SHA-256 and size.
- Preview SHA-256 and size when a preview is used.
- A short note that Telegram preview is intentionally capped for bot delivery.

## Acceptance gates

A media deliverable is ready when:

- Planner says original can send, **or** preview exists and is <= 48 MiB.
- Master asset has durable path/link outside Telegram.
- `ffprobe` + checksums are captured.
- Visual QA passes brand/readability checks.
- No live/public upload is performed unless Cody explicitly requests it; otherwise produce local/archive artifacts and private review links only.

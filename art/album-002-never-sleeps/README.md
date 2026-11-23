# NEVER SLEEPS — album 002 (DXD-002)

Front + back sleeve for **D0XED DEV & B00M**, 23 OCT → 23 NOV 2026.
Pixel-art East Coast night, locked palette, sleeve typography.

## Pipeline
1. Base scenes generated on the host image model (1024×1024), raw renders kept as
   `raw-rooftop.png` (front) and `raw-brick.png` (back).
2. `pixelfy()` converts each soft render into honest pixel art: highlight-weighted
   area downsample to a 320 logical grid (so lit windows / neon / the moon survive
   instead of averaging away), a mild midtone lift, then a snap to a fixed 16-colour
   palette. Upscaled ×5 with NEAREST → 1600×1600.
3. Typography is composited programmatically (Pillow), never by the image model —
   so spelling is guaranteed. **Every `0` is slashed or dotted** so `D0XED` / `B00M`
   cannot read as `DOXED` / `BOOM`.
4. `back.py` runs a box-collision audit over every laid-out element and refuses to
   report success if two boxes intersect.

## Files
- `front.py` → `front.png` — rooftop night scene, title, artist, label mark, advisory.
- `back.py`  → `back.png`  — brick-portrait panel + 12-track list + credits + barcode.

## Palette (16)
navy `#001240` · ink `#03080f` · navy-mid `#0a1a3a` · slate `#17233d` · steel `#2c3a4d`
steel-2 `#39474e` · conc `#554d51` / `#675c5c` · brick `#7a3b34` / `#4a2620`
amber `#b5651d` / `#ffb347` / `#ffe9b0` · cyan `#00d4ff` / `#0a7fa8` · white `#eef6ff`

Tracklist and credits are real shipped work from the month, not decoration.

## Lyrics package

`NEVER-SLEEPS-LYRICS.md` is the full 12-cut lyric album: for every track a
pasteable STYLE field (<=1000 chars), an EXCLUDE line, and full metatagged
lyrics (<=3000 chars), plus the tempo/key/bar map derived from the sleeve
runtimes (`bars = seconds x BPM / 240`). Per-track sources live in `lyrics/`,
the raw style/exclude fields in `lyrics/style/`.

Album DNA: one narrator across all twelve cuts; East Coast crate-rooted
production (chopped soul/jazz loops, dusty sampled drums, vinyl crackle, DJ
scratch hooks) with a tuned 808 under every kit and a cold digital synth
texture the sample never had. Every cut gated through `reaper_check`;
proper-noun pronunciation hazards swept with `reaper_respell`.

Bar map: 01 Cold Open 88/E minor 39 · 02 Base Rooms 90/E minor 75 ·
03 Population Census 92/E minor 68 · 04 Black October 132/C# minor 139 ·
05 Agent Pay 84/D minor 76 · 06 Weight-Space 82/D minor 104 ·
07 The Quiet Fortnight 74/A minor 124 · 08 Exact Parity 108/A minor 109 ·
09 Pin Drift 88/A minor 73 · 10 Signing-Key Drain 136/F minor 163 ·
11 Ticker Culture 156/G# minor 118 · 12 Rail vs Candle 92/G minor 174.

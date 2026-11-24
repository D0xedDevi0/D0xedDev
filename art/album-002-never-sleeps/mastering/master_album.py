#!/usr/bin/env python3
"""NEVER SLEEPS (DXD-002) - album master. RUNS ON THE HOST, not in the sandbox.

ffmpeg/ffprobe live at /usr/local/bin on the host, and the Suno renders land in
the host's /opt/data/cache/documents/native-inputs/<hash>/ - a tree the agent
sandbox cannot see. Drive it with browser_exec (host-side Python), or a host shell.

Method
  1. Identify each render by its ID3 `title` tag. Suno stamps title, artist,
     `lyrics-eng` and a `created=<ISO>` comment into every file, and the created
     stamps confirm the sleeve running order. Do NOT match on duration: renders
     land nowhere near the planned runtimes.
  2. ONE uniform album gain, set by the measured headroom:
         gain = min(GAIN_CAP, TARGET_TP - max_true_peak)
     Per-track loudness matching is the mistake to avoid - it flattens the
     record, and the record's dynamics are the point.
  3. 30 ms fade-in, 1.6 s fade-out, 48 kHz stereo, 320 kbps.
  4. Full ID3v2.3 + embedded cover, then one continuous album file with GAP
     seconds of silence between cuts.

  python3 master_album.py measure    # measure only
  python3 master_album.py            # measure, master, tag, concat
"""
import glob, json, os, re, subprocess as sp, sys

SRC    = "/opt/data/cache/documents/native-inputs"
OUT    = "/opt/data/work/never-sleeps-master"
ART    = "cover.jpg"                    # 1000x1000 jpg built from the sleeve art
ALBUM  = "NEVER SLEEPS"
ARTIST = "D0XED DEV & B00M"
YEAR   = "2026"
GENRE  = "Hip-Hop/Rap"
NOTE   = "D0XEDDEV RECORDS / CATALOG D0XED-002"
FADE_IN, FADE_OUT = 0.03, 1.6
TARGET_TP, GAIN_CAP = -1.0, 1.6         # streaming-safe ceiling on the gain
GAP, BITRATE = 2.0, "320k"

ORDER = ["Cold Open (Thesis)", "Base Rooms", "Population Census", "Black October",
         "Agent Pay", "Weight-Space", "The Quiet Fortnight", "Exact Parity",
         "Pin Drift", "Signing-Key Drain", "Ticker Culture", "Rail vs Candle (Outro)"]

def probe(f, entries):
    r = sp.run(["ffprobe", "-v", "error", "-show_entries", entries, "-of", "json", f],
               capture_output=True, text=True)
    return json.loads(r.stdout)

def i_tp(f):
    r = sp.run(["ffmpeg", "-hide_banner", "-nostats", "-i", f, "-af", "ebur128=peak=true",
                "-f", "null", "-"], capture_output=True, text=True)
    return (float(re.findall(r"I:\s+(-?\d+\.\d+)\s+LUFS", r.stderr)[-1]),
            float(re.findall(r"Peak:\s+(-?\d+\.\d+)\s+dBFS", r.stderr)[-1]))

def renders():
    out = {}
    for f in sorted(glob.glob(SRC + "/*/audio_*.mp3")):
        t = probe(f, "format_tags=title")["format"].get("tags", {}).get("title")
        out.setdefault(t, f)            # every upload is stored twice, byte-identical
    return out

def measure():
    idx, rows = renders(), []
    for n, t in enumerate(ORDER, 1):
        f = idx.get(t) or sys.exit("missing render: " + t)
        i, tp = i_tp(f)
        rows.append(dict(n=n, t=t, f=f,
                         dur=float(probe(f, "format=duration")["format"]["duration"]),
                         i=i, tp=tp))
    return rows

def master(rows):
    gain = round(min(GAIN_CAP, TARGET_TP - max(r["tp"] for r in rows)), 2)
    print("album gain %+.2f dB" % gain)
    outs = []
    for r in rows:
        dst = "%s/%02d %s.mp3" % (OUT, r["n"], r["t"])
        af = "volume=%sdB,afade=t=in:st=0:d=%s,afade=t=out:st=%.2f:d=%s" % (
             gain, FADE_IN, max(0.0, r["dur"] - FADE_OUT - 0.1), FADE_OUT)
        sp.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", r["f"],
                "-map", "0:a", "-map_metadata", "0", "-af", af,
                "-c:a", "libmp3lame", "-b:a", BITRATE, "-ar", "48000", "-ac", "2",
                "-id3v2_version", "3", "-write_id3v1", "1",
                "-metadata", "title=" + r["t"], "-metadata", "artist=" + ARTIST,
                "-metadata", "album_artist=" + ARTIST, "-metadata", "album=" + ALBUM,
                "-metadata", "track=%d/%d" % (r["n"], len(rows)),
                "-metadata", "date=" + YEAR, "-metadata", "genre=" + GENRE,
                "-metadata", "comment=" + NOTE, dst], check=True)
        outs.append(dst)
    return outs

def attach_cover(files, cover):
    """Remux the cover in as an attached picture. -c copy keeps the audio AND the
    lyrics-eng frame; a re-encode through ffmpeg's id3 writer loses the lyrics.
    The temp name must keep a .mp3 extension or the muxer can't be chosen."""
    if not os.path.exists(cover):
        print("no cover at " + cover + " - skipping art"); return
    for f in files:
        tmp = f[:-4] + ".tmp.mp3"
        sp.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", f, "-i", cover,
                "-map", "0", "-map", "1", "-map_metadata", "0", "-c", "copy",
                "-disposition:v", "attached_pic", "-id3v2_version", "3",
                "-metadata:s:v", "title=Album cover",
                "-metadata:s:v", "comment=Cover (front)", tmp], check=True)
        os.replace(tmp, f)

def concat_album(tracks, cover, out):
    sil = OUT + "/_sil.mp3"
    sp.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "lavfi",
            "-i", "anullsrc=r=48000:cl=stereo", "-t", str(GAP),
            "-c:a", "libmp3lame", "-b:a", BITRATE, sil], check=True)
    lst = OUT + "/_list.txt"
    with open(lst, "w") as fh:
        for k, f in enumerate(tracks):
            fh.write("file '%s'\n" % f)
            if k < len(tracks) - 1:
                fh.write("file '%s'\n" % sil)
    sp.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0",
            "-i", lst, "-c", "copy", "-id3v2_version", "3", "-metadata", "title=" + ALBUM,
            "-metadata", "artist=" + ARTIST, "-metadata", "album=" + ALBUM,
            "-metadata", "date=" + YEAR, "-metadata", "comment=" + NOTE, out], check=True)
    attach_cover([out], cover)

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    rows = measure()
    for r in rows:
        print("%02d %-24s %6.1fs  I=%.2f  TP=%.2f" % (r["n"], r["t"], r["dur"], r["i"], r["tp"]))
    tot = sum(r["dur"] for r in rows)
    print("mean I=%.2f  max TP=%.2f  total=%d:%02d" % (
        sum(r["i"] for r in rows) / len(rows), max(r["tp"] for r in rows),
        int(tot // 60), int(tot % 60)))
    if len(sys.argv) > 1 and sys.argv[1] == "measure":
        sys.exit()
    tracks = master(rows)
    attach_cover(tracks, OUT + "/" + ART)
    concat_album(tracks, OUT + "/" + ART, OUT + "/NEVER-SLEEPS-ALBUM-320.mp3")
    print("done - %d tracks + continuous album in %s" % (len(tracks), OUT))

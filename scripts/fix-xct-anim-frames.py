#!/usr/bin/env python3
"""Idempotent repair: x_client_transaction vs X's 2026-11-25 homepage change.

SYMPTOM (whole credit-free client down — xcli AND the xurl shim, reads + writes)
  MENTIONS_SOURCE_ERROR: 'Stylesheet' object has no attribute 'children'
  IndexError: list index out of range   (transaction.py get_2d_array / animate)

CAUSE
  ClientTransaction.get_frames() does select("[id^='loading-x-anim']") and X now
  ships SIX matching nodes:
     <style id="loading-x-anim-css">   <- bs4 >=4.13 Stylesheet (NavigableString,
                                          has NO .children) -> AttributeError
     <div   id="loading-x-anim-svgs">  <- wrapper
     <svg   id="loading-x-anim-0..3">  <- the four real animation frames
  frames[key_bytes[5] % 4] could land on the <style>/div, so the animation-key
  parse walked into a Stylesheet or off the end of the list.  _tid() builds
  x-client-transaction-id for EVERY request, so this one selector takes the
  entire credit-free client down (xcli mentions/search/read AND xcli reply).

FIX (in place, venv site-packages, CRLF preserved)
  * get_frames(): scope to svg[id^='loading-x-anim-'] + Tag-name fallback.
  * get_2d_array(): walk only bs4.Tag children; digit class [^0-9]+ instead of a
    raw string holding a DOUBLED backslash (that silently eats every digit and
    yields empty rows -> IndexError in animate()).

Run:  /opt/data/xcli-venv/bin/python /opt/data/scripts/fix-xct-anim-frames.py
Exit 0 = fixed or already fixed, 1 = file shape not recognised (inspect by hand).
"""
import shutil
import sys
import time

TARGET = (sys.argv[1] if len(sys.argv) > 1 else
          "/opt/data/xcli-venv/lib/python3.12/site-packages/x_client_transaction/transaction.py")

FRAMES_FIX = (
    "        # 2026-11-26: X emits <style id=\"loading-x-anim-css\"> + a\n"
    "        # <div id=\"loading-x-anim-svgs\"> wrapper alongside the four real\n"
    "        # <svg id=\"loading-x-anim-N\"> frames; the bare prefix selector\n"
    "        # matched all six and could land on the <style> (bs4 Stylesheet, no\n"
    "        # .children). Scope to the SVG frames.\n"
    "        frames = home_page_response.select(\"svg[id^='loading-x-anim-']\")\n"
    "        if len(frames) < 4:\n"
    "            frames = [f for f in home_page_response.select(\"[id^='loading-x-anim']\")\n"
    "                      if getattr(f, \"name\", None) == \"svg\"]\n"
    "        return frames\n"
)

ARR_FIX = (
    "        # 2026-11-26: only walk Tag children; [^0-9]+ keeps digits intact.\n"
    "        _svg = frames[key_bytes[5] % 4]\n"
    "        _g = [c for c in _svg.children if isinstance(c, bs4.Tag)][0]\n"
    "        _d = [c for c in _g.children if isinstance(c, bs4.Tag)][1].get(\"d\")\n"
    "        return [[int(x) for x in re.sub(\"[^0-9]+\", \" \", item).strip().split()]\n"
    "                for item in _d[9:].split(\"C\")]\n"
)

NEEDLE_FRAMES = b"home_page_response.select(\"[id^='loading-x-anim']\")"
NEEDLE_ARR = b"frames[key_bytes[5] % 4].children)[0].children)[1].get(\"d\")"


def main():
    raw = open(TARGET, "rb").read()

    if b"svg[id^='loading-x-anim-']" in raw:
        print("already fixed:", TARGET)
        return 0

    if NEEDLE_FRAMES not in raw or NEEDLE_ARR not in raw:
        print("UNRECOGNISED file shape — inspect by hand:", TARGET)
        print("  frames needle:", NEEDLE_FRAMES in raw,
              "| array needle:", NEEDLE_ARR in raw)
        return 1

    nl = "\r\n" if b"\r\n" in raw else "\n"
    frames_fix = FRAMES_FIX.replace("\n", nl).encode()
    arr_fix = ARR_FIX.replace("\n", nl).encode()

    out, hits = [], 0
    for line in raw.splitlines(keepends=True):
        if NEEDLE_FRAMES in line:
            out.append(frames_fix)
            hits += 1
            continue
        if NEEDLE_ARR in line:
            out.append(arr_fix)
            hits += 1
            continue
        out.append(line)

    if hits != 2:
        print("expected 2 matches, got", hits, "- not writing")
        return 1

    backup = TARGET + ".bak-" + time.strftime("%Y%m%dT%H%M%SZ")
    shutil.copy2(TARGET, backup)
    open(TARGET, "wb").write(b"".join(out))
    print("patched:", TARGET)
    print("backup :", backup)
    print("verify : HOME=/opt/data XCLI_COOKIES=/opt/data/.secrets/x-cookies.json "
          "/opt/data/.local/bin/xcli mentions -n 3")
    return 0


if __name__ == "__main__":
    sys.exit(main())

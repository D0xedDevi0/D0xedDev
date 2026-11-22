#!/usr/bin/env python3
"""Render the same self-portrait as ASCII -- the vector image, resampled to characters."""
from PIL import Image, ImageChops, ImageOps

RAMP = " .:-=+*#%@"


def to_ascii(path, cols=100, gamma=0.85):
    rgb = Image.open(path).convert("RGB")
    w, h = rgb.size
    rows = max(1, int(cols * (h / w) * 0.5))
    # channel-max: the drawing is neon line-work on navy, so max() reads the strokes
    r, g, b = rgb.split()
    lum = ImageChops.lighter(ImageChops.lighter(r, g), b).resize((cols, rows), Image.LANCZOS)
    lum = ImageOps.autocontrast(lum, cutoff=0)
    px = list(lum.getdata())
    lines = []
    for row in range(rows):
        lines.append("".join(
            RAMP[min(len(RAMP) - 1, int(((px[row * cols + c] / 255.0) ** gamma) * len(RAMP)))]
            for c in range(cols)).rstrip())
    return lines


for cols in (100, 56, 48):
    lines = to_ascii("hermes_self_portrait.png", cols=cols)
    head = "+" + "-" * cols + "+"
    body = "\n".join([head] + ["|" + l.ljust(cols) + "|" for l in lines] + [head])
    name = "ascii_%d.txt" % cols
    open(name, "w").write("HERMES -- SELF-PORTRAIT NO.1 (ascii, %d cols)\n\n%s\n" % (cols, body))
    print("== %s ==" % name)
print(open("ascii_56.txt").read())

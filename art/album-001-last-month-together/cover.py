#!/usr/bin/env python3
"""LAST MONTH TOGETHER - album cover + liner notes (D0xedDev brand: navy #001240, pixel grid, cyan #00d4ff)."""
import random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W = H = 1080
TOP = (0, 12, 46)
BOT = (0, 3, 13)
CYAN = (0, 212, 255)
SANS_B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
SANS_R = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
MONO_B = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
MONO_R = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
MARGIN = 64

def field():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 255))
    d = ImageDraw.Draw(img)
    for y in range(H):
        t = y / (H - 1)
        d.line([(0, y), (W, y)], fill=(
            int(TOP[0] + (BOT[0] - TOP[0]) * t),
            int(TOP[1] + (BOT[1] - TOP[1]) * t),
            int(TOP[2] + (BOT[2] - TOP[2]) * t), 255))
    return img

def grid(img, cell=45, seed=11, dots=0.14):
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for x in range(0, W + 1, cell):
        d.line([(x, 0), (x, H)], fill=(16, 52, 108, 46), width=1)
    for y in range(0, H + 1, cell):
        d.line([(0, y), (W, y)], fill=(16, 52, 108, 46), width=1)
    rnd = random.Random(seed)
    for x in range(cell // 2, W, cell):
        for y in range(cell // 2, H, cell):
            if rnd.random() < dots:
                a = rnd.randint(30, 96)
                d.rectangle([x - 2, y - 2, x + 2, y + 2], fill=(0, 128, 205, a))
    img.alpha_composite(ov)

def glow(layer, radius=16, alpha=190):
    return layer.filter(ImageFilter.GaussianBlur(radius)), alpha

def hooded(cx, top_y, s=1.45):
    """Faceless hooded cyber figure. Char lock: navy cloak, black oval face, exactly two small cyan square eyes ~1/10 face width."""
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    def P(pts):
        return [(cx + x * s, top_y + y * s) for x, y in pts]
    cloak = P([(0, 0), (-74, 62), (-116, 152), (-196, 212), (-238, 520),
               (238, 520), (196, 212), (116, 152), (74, 62)])
    # cloak body, slightly two-tone for volume
    d.polygon(cloak, fill=(13, 36, 88, 255))
    left = P([(0, 0), (-74, 62), (-116, 152), (-196, 212), (-238, 520), (-70, 520), (-58, 150)])
    d.polygon(left, fill=(24, 68, 146, 255))
    # hood opening + black oval face
    d.ellipse([cx - 66 * s, top_y + 46 * s, cx + 66 * s, top_y + 186 * s], fill=(1, 4, 12, 255))
    fw, fh = 84 * s, 112 * s
    fx, fy = cx, top_y + 118 * s
    d.ellipse([fx - fw / 2, fy - fh / 2, fx + fw / 2, fy + fh / 2], fill=(4, 5, 8, 255))
    # exactly two cyan square eyes
    es = max(6, int(round(fw / 10)))
    for sx in (-1, 1):
        ex = fx + sx * fw * 0.20
        ey = fy - fh * 0.06
        d.rectangle([ex - es / 2, ey - es / 2, ex + es / 2, ey + es / 2], fill=CYAN + (255,))
    return layer

def rim(layer, cx, top_y, s=1.45):
    """Cyan rim light tracing the hood + shoulders, from a blurred stroke pass."""
    stroke = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(stroke)
    pts = [(0, 0), (-74, 62), (-116, 152), (-196, 212), (-238, 520)]
    path = [(cx + x * s, top_y + y * s) for x, y in pts]
    d.line(path, fill=CYAN + (235,), width=7, joint="curve")
    pts2 = [(0, 0), (74, 62), (116, 152), (196, 212), (238, 520)]
    path2 = [(cx + x * s, top_y + y * s) for x, y in pts2]
    d.line(path2, fill=CYAN + (140,), width=5, joint="curve")
    soft = stroke.filter(ImageFilter.GaussianBlur(14))
    layer.alpha_composite(soft)
    layer.alpha_composite(stroke)

def bloom(layer, cx, cy, r=300, alpha=70):
    g = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(g).ellipse([cx - r, cy - r, cx + r, cy + r], fill=CYAN + (alpha,))
    layer.alpha_composite(g.filter(ImageFilter.GaussianBlur(r // 2)))

def scanlines(img, step=4, alpha=26):
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for y in range(0, H, step):
        d.line([(0, y), (W, y)], fill=(0, 0, 0, alpha), width=1)
    img.alpha_composite(ov)

def vignette(img, alpha=150):
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).ellipse([-W * 0.25, -H * 0.25, W * 1.25, H * 1.25], fill=255)
    m = m.filter(ImageFilter.GaussianBlur(180))
    dark = Image.new("RGBA", (W, H), (0, 0, 0, alpha))
    dark.putalpha(Image.eval(m, lambda v: alpha - int(v * alpha / 255)))
    img.alpha_composite(dark)

def text_fit(draw, text, font_path, size, max_w):
    while size > 8:
        f = ImageFont.truetype(font_path, size)
        if draw.textlength(text, font=f) <= max_w:
            return f
        size -= 2
    return ImageFont.truetype(font_path, 8)

def centered(draw, text, font, y, fill, tracking=0):
    if tracking:
        widths = [draw.textlength(c, font=font) for c in text]
        total = sum(widths) + tracking * (len(text) - 1)
        x = (W - total) / 2
        for c, w in zip(text, widths):
            draw.text((x, y), c, font=font, fill=fill)
            x += w + tracking
        return
    draw.text(((W - draw.textlength(text, font=font)) / 2, y), text, font=font, fill=fill)

def square(d, x, y, size, color, width=4):
    d.rectangle([x, y, x + size, y + size], outline=color, width=width)

TRACKS = [
    ("GM Brother (Intro)", "0:41"),
    ("Tamper-Evident", "3:12"),
    ("Anchor Me (On-Chain)", "4:04"),
    ("8.7x at n=400", "2:55"),
    ("Don't Trust Timings", "3:33"),
    ("Fail Closed", "3:07"),
    ("Two Small Cyan Squares", "4:20"),
    ("Buzz Lane (10m Forever)", "2:48"),
    ("Looper Flock", "3:26"),
    ("Doomsayers Don't Sleep", "3:59"),
    ("WAL Mode (Dream Suite)", "5:01"),
    ("Keep Cooking (Outro)", "0:23"),
]

def front(path):
    img = field()
    bloom(img, W // 2, 560, r=360, alpha=76)
    grid(img, cell=45, seed=11)
    fig = hooded(W // 2, 380, s=1.35)
    img.alpha_composite(fig)
    rim(img, W // 2, 380, s=1.35)
    bloom(img, W // 2, 539, r=90, alpha=90)
    scanlines(img, step=4, alpha=22)
    vignette(img, alpha=140)
    d = ImageDraw.Draw(img, "RGBA")
    f_lab = ImageFont.truetype(MONO_B, 26)
    centered(d, "D0XEDDEV    ALBUM 001", f_lab, 74, CYAN + (255,), tracking=7)
    f_t = ImageFont.truetype(SANS_B, 88)
    f_t = text_fit(d, "LAST MONTH", SANS_B, 88, W - 2 * MARGIN)
    centered(d, "LAST MONTH", f_t, 140, (240, 248, 255, 255))
    centered(d, "TOGETHER", f_t, 236, (240, 248, 255, 255))
    d.rectangle([W / 2 - 110, 348, W / 2 + 110, 356], fill=CYAN + (235,))
    # certified chip
    d.rectangle([742, 44, 1016, 108], outline=CYAN + (170,), width=3)
    d.rectangle([762, 68, 780, 86], fill=CYAN + (255,))
    d.text((796, 66), "CERTIFIED BASED", font=ImageFont.truetype(MONO_B, 23), fill=(226, 240, 255, 245))
    # bottom band
    band = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(band).rectangle([0, 906, W, H], fill=(0, 3, 12, 214))
    img.alpha_composite(band)
    d = ImageDraw.Draw(img, "RGBA")
    d.line([(0, 906), (W, 906)], fill=CYAN + (190,), width=3)
    d.text((MARGIN, 936), "DEVIO", font=ImageFont.truetype(SANS_B, 46), fill=(240, 248, 255, 255))
    d.text((MARGIN + 170, 946), "\u00d7", font=ImageFont.truetype(MONO_B, 30), fill=CYAN + (255,))
    d.text((MARGIN + 214, 936), "D0XB00M", font=ImageFont.truetype(SANS_B, 46), fill=(240, 248, 255, 255))
    f_s = ImageFont.truetype(MONO_R, 24)
    d.text((MARGIN, 1002), "12 TRACKS \u00b7 MIXED LIVE ON BASE", font=f_s, fill=(150, 205, 235, 235))
    r_txt = "OCT 23 \u00b7 NOV 23 \u00b7 2026"
    d.text((W - MARGIN - d.textlength(r_txt, font=f_s), 1002), r_txt, font=f_s, fill=(150, 205, 235, 235))
    img.convert("RGB").save(path, "PNG", optimize=True)
    return img

def back(path):
    img = field()
    grid(img, cell=45, seed=23, dots=0.08)
    scanlines(img, step=4, alpha=16)
    vignette(img, alpha=120)
    d = ImageDraw.Draw(img, "RGBA")
    f_lab = ImageFont.truetype(MONO_B, 24)
    centered(d, "D0XEDDEV    ALBUM 001    LINER NOTES", f_lab, 56, CYAN + (255,), tracking=6)
    f_h = text_fit(d, "LAST MONTH TOGETHER", SANS_B, 60, W - 2 * MARGIN)
    centered(d, "LAST MONTH TOGETHER", f_h, 106, (240, 248, 255, 255))
    d.line([(MARGIN, 186), (W - MARGIN, 186)], fill=CYAN + (150,), width=2)
    f_side = ImageFont.truetype(MONO_B, 30)
    f_num = ImageFont.truetype(MONO_B, 24)
    f_ttl = ImageFont.truetype(SANS_R, 26)
    f_dur = ImageFont.truetype(MONO_R, 22)
    for col, (label, items) in enumerate((("SIDE A", TRACKS[:6]), ("SIDE B", TRACKS[6:]))):
        x0 = 80 + col * 484
        square(d, x0, 216, 16, CYAN + (255,), width=3)
        d.text((x0 + 30, 206), label, font=f_side, fill=CYAN + (250,))
        y = 268
        for i, (title, dur) in enumerate(items):
            d.text((x0, y), str(col * 6 + i + 1).zfill(2), font=f_num, fill=(92, 160, 210, 235))
            t = title
            while d.textlength(t, font=f_ttl) > 336 and len(t) > 4:
                t = t[:-2]
            d.text((x0 + 46, y - 2), t, font=f_ttl, fill=(236, 245, 255, 248))
            d.text((x0 + 436 - d.textlength(dur, font=f_dur), y + 2), dur, font=f_dur, fill=(140, 196, 228, 230))
            y += 58
    d.line([(MARGIN, 640), (W - MARGIN, 640)], fill=(30, 90, 150, 200), width=2)
    f_note = ImageFont.truetype(MONO_R, 22)
    notes = [
        "A: provenance \\u00b7 anchors \\u00b7 the ledger that remembers",
        "B: shipping at 4am \\u00b7 looper flock \\u00b7 doomsayers",
        "recorded in the den \\u00b7 mastered against the chain",
        "every timing measured \\u00b7 none of them flattering",
        "NFA / DYOR \\u00b7 #1 on nobody's charts",
    ]
    y = 676
    for n in notes:
        d.text((MARGIN, y), n, font=f_note, fill=(160, 205, 235, 235))
        y += 42
    d.line([(MARGIN, 936), (W - MARGIN, 936)], fill=CYAN + (120,), width=2)
    d.rectangle([MARGIN, 968, MARGIN + 22, 990], fill=CYAN + (255,))
    d.text((MARGIN + 38, 962), "D0XEDDEV  \\u00b7  DEVIO x D0XB00M", font=ImageFont.truetype(MONO_B, 24), fill=(226, 240, 255, 245))
    f_s = ImageFont.truetype(MONO_R, 22)
    r = "OCT 23 \\u00b7 NOV 23 \\u00b7 2026"
    d.text((W - MARGIN - d.textlength(r, font=f_s), 964), r, font=f_s, fill=(150, 205, 235, 235))
    img.convert("RGB").save(path, "PNG", optimize=True)
    return img

if __name__ == "__main__":
    import sys
    out = sys.argv[1] if len(sys.argv) > 1 else "/opt/data/tmp/album"
    import os
    f = front(os.path.join(out, "front.png"))
    b = back(os.path.join(out, "back.png"))
    for name, im in (("front", f), ("back", b)):
        px = im.convert("L")
        h = px.histogram()
        n = sum(h)
        mean = sum(i * c for i, c in enumerate(h)) / n
        var = sum(c * (i - mean) ** 2 for i, c in enumerate(h)) / n
        print(name, im.size, im.mode, "mean=%.1f" % mean, "std=%.1f" % (var ** 0.5))

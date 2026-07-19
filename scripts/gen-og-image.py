#!/usr/bin/env python3
"""
Generate the D0xedDev social link-preview (OpenGraph / Twitter card) image.

- 1200x630 OG standard size
- Base-blue (#0052FF) header band across the top with the D0XEDDEV wordmark
- The uploaded pixel-art DEVIO emblem on the right, with a soft blue halo
- Tagline "Code. Culture. Base." + agent-hub subtext on the left

Usage:
    .venv/bin/python scripts/gen-og-image.py
Outputs: public/og-d0xeddev.png
"""
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EMBLEM = "/opt/data/cache/images/img_270073b27089.jpg"
OUT = os.path.join(ROOT, "public", "og-d0xeddev.png")

W, H = 1200, 630
BASE_BLUE = (0, 82, 255)        # #0052FF — Base brand blue
BASE_BLUE_HI = (47, 120, 255)
BASE_BLUE_DK = (0, 40, 150)
BG = (6, 7, 12)                 # near-black with a blue tint
WHITE = (255, 255, 255)
SLATE = (150, 162, 190)
CYAN = (90, 210, 255)

FONT_DIR = "/usr/share/fonts/truetype/dejavu"
BOLD = os.path.join(FONT_DIR, "DejaVuSans-Bold.ttf")
REG = os.path.join(FONT_DIR, "DejaVuSans.ttf")
MONO = os.path.join(FONT_DIR, "DejaVuSansMono.ttf")


def font(path, size):
    return ImageFont.truetype(path, size)


def vgrad(draw, box, c1, c2):
    """Vertical gradient fill inside box (x0,y0,x1,y1)."""
    x0, y0, x1, y1 = box
    for y in range(y0, y1):
        t = (y - y0) / max(1, (y1 - y0))
        r = int(c1[0] + (c2[0] - c1[0]) * t)
        g = int(c1[1] + (c2[1] - c1[1]) * t)
        b = int(c1[2] + (c2[2] - c1[2]) * t)
        draw.line([(x0, y), (x1, y)], fill=(r, g, b))


def text_w(draw, s, f):
    bb = draw.textbbox((0, 0), s, font=f)
    return bb[2] - bb[0]


def main():
    img = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(img)

    # ---- soft blue halo behind emblem (built on an RGBA layer, blurred) ----
    halo = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    hd = ImageDraw.Draw(halo)
    cx, cy, rx, ry = 880, 380, 300, 300
    hd.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(0, 82, 255, 90))
    halo = halo.filter(ImageFilter.GaussianBlur(70))
    img = Image.alpha_composite(img.convert("RGBA"), halo).convert("RGB")
    draw = ImageDraw.Draw(img)

    # ---- Base-blue top header band ----
    HEADER_H = 118
    vgrad(draw, (0, 0, W, HEADER_H), BASE_BLUE_HI, BASE_BLUE)
    # bottom edge accent line
    draw.rectangle([0, HEADER_H - 3, W, HEADER_H], fill=BASE_BLUE_DK)

    # wordmark
    f_word = font(BOLD, 54)
    draw.text((44, 30), "D0XEDDEV", font=f_word, fill=WHITE)
    # right-side "BASE 8453" tag
    f_tag = font(BOLD, 26)
    tag = "BASE  ·  8453"
    tw = text_w(draw, tag, f_tag)
    draw.text((W - 44 - tw, 46), tag, font=f_tag, fill=(220, 230, 255))

    # ---- left column: tagline + subtext ----
    f_tagline = font(BOLD, 60)
    lines = ["Code.", "Culture.", "Base."]
    y = 200
    for ln in lines:
        draw.text((48, y), ln, font=f_tagline, fill=WHITE)
        y += 70

    f_sub = font(REG, 27)
    draw.text((50, y + 14), "The based agent hub on Base L2", font=f_sub, fill=SLATE)
    f_sub2 = font(MONO, 22)
    draw.text((50, y + 54), "$DEVIO  ·  x402  ·  Agent Intel", font=f_sub2, fill=CYAN)

    # ---- emblem on the right ----
    em = Image.open(EMBLEM).convert("RGBA")
    # crop to square center
    ew, eh = em.size
    s = min(ew, eh)
    em = em.crop(((ew - s) // 2, (eh - s) // 2, (ew - s) // 2 + s, (eh - s) // 2 + s))
    esize = 470
    em = em.resize((esize, esize), Image.LANCZOS)
    # circular mask so the emblem reads as a clean disc on the dark card
    mask = Image.new("L", (esize, esize), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, esize, esize], fill=255)
    em = em.putalpha(mask) or em
    ex = 880 - esize // 2
    ey = 370 - esize // 2
    img.paste(em, (ex, ey), em)

    # thin base-blue frame around the whole card for polish
    draw.rectangle([2, 2, W - 3, H - 3], outline=(0, 82, 255, 120), width=3)

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    img.save(OUT, "PNG")
    print("wrote", OUT, img.size)


if __name__ == "__main__":
    main()

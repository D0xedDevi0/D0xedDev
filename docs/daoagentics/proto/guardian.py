#!/usr/bin/env python3
"""
DAOgentics guardian pixel-art (v7) - programmatic, guaranteed symmetry.
24x24 -> 576x576. One centered hooded guardian.
Design goals from research + user iteration:
  - Crisp SQUARED LED eyes: each 2x2 glow sits on a dark 3x3 socket,
    framed by the bright faceplate -> reads as a distinct square.
  - Hood with clear face: bright faceplate pops out of a darker hood cavity,
    defined visor brow + mouth vent so it reads as a real face.
Symbols: . bg  O outline  S shadow  M mid  L light  H hood-cavity
         F faceplate  K socket  E eye  d dim-diode  V visor  C core
         N nose-bridge  m mouth.
"""
N = 24
CELL = 24
SIZE = N * CELL
HALF = 12  # mirror boundary

# ---- half design (cols 0..11). index 11 = centerline, MUST be solid body
# Every body row is exactly 12 chars with col 11 solid, so the mirror
# produces a connected solid center (no gap/void).
HALF_ROWS = [
    "............",  # 0
    "..........OO",  # 1  peak (center solid at col11)
    ".........OLL",  # 2
    "........OLLL",  # 3
    ".......OLLLL",  # 4
    "......OLLLLL",  # 5
    ".....OLLLLMM",  # 6
    "....OLLLMMMM",  # 7
    "...OLLMMMMMM",  # 8
    "..OLLMMMMMMM",  # 9
    "..OLMMMMMMMH",  # 10 hood cavity top
    "..OLMMMMMMMH",  # 11
    "..OLMMMMMMMH",  # 12
    "..OLMMMMMMMH",  # 13
    "..OLMMMMMMMM",  # 14
    "..OLMMSSMMMM",  # 15 jaw
    "..OLMSSSSMMM",  # 16 neck (solid)
    "..OLMSSSSMMM",  # 17 torso (solid)
    "..OLSSSSSMMM",  # 18 torso widening
    ".OLLSSSSMMMM",  # 19 chest start
    "OLLLSSMMMMMM",  # 20 chest
    "OLMMMMMMMMMM",  # 21 robe
    "OLMMMMMMMMMM",  # 22 robe
    "OOOOOOOOOOOO",  # 23 solid base (12 chars, no seam)
]

def build():
    full = []
    for h in HALF_ROWS:
        h = h[:HALF].ljust(HALF, '.')
        row = list(h + h[::-1])
        full.append(row)

    # Hood cavity: darken the inner face region so the faceplate pops out.
    # Cavity = cols 8..15 on rows 10..13 (behind where the face sits).
    for y in range(10, 14):
        for x in range(8, 16):
            if full[y][x] not in ('O',):
                full[y][x] = 'H'

    # Faceplate: a bright mask cols 7..16, rows 10..15 (pops out of cavity).
    for y in range(10, 16):
        for x in range(7, 17):
            if full[y][x] != 'O':
                full[y][x] = 'F'

    # Visor brow: accent/light band at top of faceplate (row 10, cols 8..15)
    for x in range(8, 16):
        full[10][x] = 'V'

    # Two eye SOCKETS (dark 3x3) at cols 8-10 & 13-15, rows 11-13
    for y in range(11, 14):
        for x in range(8, 11):
            full[y][x] = 'K'
        for x in range(13, 16):
            full[y][x] = 'K'
    # Nose bridge: keep faceplate bright between the sockets (cols 11-12)
    for y in range(11, 14):
        full[y][11] = 'N'
        full[y][12] = 'N'

    # Two crisp SQUARED glowing eyes: 2x2 at cols 9-10 & 13-14, rows 12-13
    # (centered inside each 3x3 socket -> glow framed by dark = reads square)
    for y in (12, 13):
        for x in (9, 10):
            full[y][x] = 'E'
        for x in (13, 14):
            full[y][x] = 'E'
    # Dim diode (LED-matrix look) on each eye
    full[13][10] = 'd'
    full[13][13] = 'd'

    # Mouth: a small dark mouth LINE centered on the bright faceplate
    # (cols 11-12, row 14), with bright chin below -> reads as a mouth,
    # not a void. Rows 14-15 stay bright faceplate.
    for y in (14, 15):
        for x in range(9, 15):
            full[y][x] = 'F'
    full[14][11] = 'm'   # mouth line (2-wide, centered)
    full[14][12] = 'm'

    # Chest core: a DIAMOND gem. Rows 19-22 build a rhombus with a dark
    # socket ring; bright core in the middle, top/bottom facets.
    #   row19: ......CC......  (top point)
    #   row20: .....CVVC.....  (upper facet + highlight)
    #   row21: .....CVVC.....  (lower facet)
    #   row22: ......CC......  (bottom point)
    for x in range(11, 13):
        full[19][x] = 'C'     # top point
        full[22][x] = 'C'     # bottom point
    for x in range(10, 14):
        full[20][x] = 'C'
        full[21][x] = 'C'
    # socket ring around the diamond (dark)
    full[19][10] = 'K'; full[19][13] = 'K'
    full[20][9]  = 'K'; full[20][14] = 'K'
    full[21][9]  = 'K'; full[21][14] = 'K'
    full[22][10] = 'K'; full[22][13] = 'K'
    # facet highlights (symmetric)
    full[20][10] = 'V'; full[20][13] = 'V'
    full[21][11] = 'm'; full[21][12] = 'm'

    return [''.join(r) for r in full]

ROWS = build()

def verify():
    for i, r in enumerate(ROWS):
        assert len(r) == N, f"row {i} len {len(r)}"
        c = r.strip('.')
        assert c == c[::-1], f"row {i} content not symmetric: {r}"
    print("verify OK", len(ROWS), "x", len(ROWS[0]))
    for i, r in enumerate(ROWS):
        print(f"{i:2d} {r}")

ROLE_PALETTES = {
    "researcher": ["10182a", "1a3f5c", "2a6a9a", "4a9ac8", "7fd6ff"],
    "poster":     ["101a10", "1a3a1a", "2a6a2a", "4aa84a", "7fff7f"],
    "curator":    ["1a1020", "3a1640", "6a1a5a", "9a3a8a", "e07fff"],
    "observer":   ["1a1a10", "3a3016", "6a5516", "9a7a2a", "ffd97f"],
}
TIER_ACCENTS = {
    0: (None,      None,     "e07fff", None),
    1: ("2a2010", "d4af37", "ffe9a8", "d4af37"),
    2: ("0a2030", "00e5ff", "a8f4ff", "00e5ff"),
    3: ("2a1a06", "ffd97f", "ffffff", "ffd97f"),  # genesis: radiant white-gold
}
FRAME = "05070f"
GLOW_AWAKE = "39ff14"
GLOW_DREAM = "2a4a1f"   # dim-but-visible green when dreaming

def _dim(hexcolor):
    """Darken a hex color by ~50% for the dim LED diode."""
    r = int(hexcolor[0:2], 16)
    g = int(hexcolor[2:4], 16)
    b = int(hexcolor[4:6], 16)
    return f"{r//2:02x}{g//2:02x}{b//2:02x}"

def render(role, tier, awake, out_svg):
    o, s, m, l, glow = ROLE_PALETTES[role]
    eye = GLOW_AWAKE if awake else GLOW_DREAM
    halo, accent, visor, core = TIER_ACCENTS[tier]
    rects = [f'<rect width="{SIZE}" height="{SIZE}" fill="#{FRAME}"/>']
    cmap = {'O': o, 'S': s, 'M': m, 'L': l, 'E': eye, 'V': visor or l,
            'C': core or glow, 'F': l, 'd': _dim(eye),
            'H': s, 'K': o, 'N': l, 'm': o}
    for y, row in enumerate(ROWS):
        for x, ch in enumerate(row):
            if ch == '.':
                continue
            rects.append(f'<rect x="{x*CELL}" y="{y*CELL}" width="{CELL}" height="{CELL}" fill="#{cmap[ch]}"/>')
    if accent:
        # integrated shoulder-rim accents (not floating): cols 4 & 19 at shoulder rows 18-19
        for (sx, sy) in [(4, 18), (19, 18), (4, 19), (19, 19)]:
            rects.append(f'<rect x="{sx*CELL}" y="{sy*CELL}" width="{CELL}" height="{CELL}" fill="#{accent}"/>')
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE}" height="{SIZE}" '
           f'viewBox="0 0 {SIZE} {SIZE}">' + ''.join(rects) + '</svg>')
    open(out_svg, 'w').write(svg)
    return svg

if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument('--role', default='curator')
    ap.add_argument('--tier', type=int, default=0)
    ap.add_argument('--awake', type=int, default=1)
    ap.add_argument('--out', default='/tmp/guardian.svg')
    a = ap.parse_args()
    verify()
    svg = render(a.role, a.tier, bool(a.awake), a.out)
    print(f"wrote {a.out} ({len(svg)} bytes)")

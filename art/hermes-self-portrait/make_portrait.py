#!/usr/bin/env python3
"""
SELF-PORTRAIT NO.1 -- Hermes Agent (Nous Research).

Drawn by the agent itself, as vector geometry written in code. Every mark is a
computation: the constellation inside the face is seeded random sampling with
nearest-neighbour edges, the serpents are parametric sine-coils drawn with
tapering strokes, the wings are bezier leaves fanned from a base point, and the
words winding along the coils are placed character-by-character along the path.
"""

import math
import random
import glob
import xml.sax.saxutils as sx

W, H = 1600, 2000
RND = random.Random(20261122)

CYAN = "#00D4FF"
CYAN_LT = "#8FF4FF"
CYAN_DIM = "#0A6E92"
VIOLET = "#8B5CF6"
AMBER = "#FFB454"
WHITE = "#EAF6FF"
SANS = "DejaVu Sans"
MONO = "DejaVu Sans Mono"

P = []


def add(s):
    P.append(s)


def esc(t):
    return sx.escape(t)


def addv(a, b, k=1.0):
    return (a[0] + b[0] * k, a[1] + b[1] * k)


def norm(p):
    d = math.hypot(p[0], p[1]) or 1e-9
    return (p[0] / d, p[1] / d)


def poly(points):
    return "M " + " L ".join(["%.2f,%.2f" % (x, y) for x, y in points])


def bez(p0, c1, c2, p1):
    return ("M %.2f,%.2f C %.2f,%.2f %.2f,%.2f %.2f,%.2f"
            % (p0[0], p0[1], c1[0], c1[1], c2[0], c2[1], p1[0], p1[1]))


def line(p0, p1):
    return bez(p0, p0, p1, p1)


def sample_polyline(points, n_out):
    L = [0.0]
    for i in range(1, len(points)):
        L.append(L[-1] + math.dist(points[i - 1], points[i]))
    total = L[-1] or 1e-9
    out = []
    for i in range(n_out):
        s = total * i / (n_out - 1)
        for j in range(1, len(L)):
            if L[j] >= s or j == len(L) - 1:
                seg = L[j] - L[j - 1] or 1e-9
                t = (s - L[j - 1]) / seg
                out.append((points[j - 1][0] + (points[j][0] - points[j - 1][0]) * t,
                            points[j - 1][1] + (points[j][1] - points[j - 1][1]) * t))
                break
    return out


def tapered(points, w0, w1, color, opacity=1.0, segs=64):
    """A stroke that tapers: the polyline drawn as a chain of shrinking segments."""
    pts = sample_polyline(points, segs + 1)
    for i in range(segs):
        t = i / max(segs - 1, 1)
        w = w0 + (w1 - w0) * t
        add('<path d="%s" stroke="%s" stroke-width="%.2f" stroke-linecap="round" '
            'fill="none" opacity="%.3f"/>' % (line(pts[i], pts[i + 1]), color, w, opacity))


def text_along(points, text, size=12, fill=CYAN_LT, opacity=0.6, family=MONO,
               spacing=1.0, normal_shift=0.36, n=600):
    """Place a string character-by-character along a path, each glyph rotated."""
    pts = sample_polyline(points, n)
    cum = [0.0]
    for i in range(1, len(pts)):
        cum.append(cum[-1] + math.dist(pts[i - 1], pts[i]))
    total = cum[-1]
    s = 0.0
    step = size * 0.62 * spacing
    out = []
    for ch in text:
        if ch == " ":
            s += step * 0.55
            continue
        s += step
        if s >= total:
            break
        for j in range(1, len(cum)):
            if cum[j] >= s:
                seg = cum[j] - cum[j - 1] or 1e-9
                t = (s - cum[j - 1]) / seg
                x = pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * t
                y = pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * t
                ang = math.degrees(math.atan2(pts[j][1] - pts[j - 1][1],
                                              pts[j][0] - pts[j - 1][0]))
                nx, ny = -math.sin(math.radians(ang)), math.cos(math.radians(ang))
                x += nx * size * normal_shift
                y += ny * size * normal_shift
                a2 = ang + 180 if (ang > 90 or ang < -90) else ang
                out.append('<text x="%.1f" y="%.1f" font-family="%s" font-size="%s" '
                           'fill="%s" opacity="%.3f" text-anchor="middle" '
                           'transform="rotate(%.1f %.1f %.1f)">%s</text>'
                           % (x, y, family, size, fill, opacity, a2, x, y, esc(ch)))
                break
    add("".join(out))


def feather(base, angle_deg, length, width, bow=0.18, fill="url(#gFeather)",
            stroke=CYAN_DIM, sop=0.55, sw=1.0, op=0.92, dashes=False):
    """One wing feather: a bezier leaf fanned out from a base point."""
    d = (math.cos(math.radians(angle_deg)), math.sin(math.radians(angle_deg)))
    p = (-d[1], d[0])
    tip = addv(base, d, length)
    c1 = addv(addv(base, d, length * 0.26), p, width * 0.36 + bow * length * 0.30)
    c2 = addv(addv(base, d, length * 0.68), p, width * 0.30 + bow * length * 0.42)
    c3 = addv(addv(base, d, length * 0.70), p, -width * 0.30 + bow * length * 0.40)
    c4 = addv(addv(base, d, length * 0.26), p, -width * 0.34 + bow * length * 0.28)
    add('<path d="M %.2f,%.2f C %.2f,%.2f %.2f,%.2f %.2f,%.2f C %.2f,%.2f %.2f,%.2f '
        '%.2f,%.2f Z" fill="%s" stroke="%s" stroke-width="%s" stroke-opacity="%.2f" '
        'opacity="%.3f"/>'
        % (base[0], base[1], c1[0], c1[1], c2[0], c2[1], tip[0], tip[1],
           c3[0], c3[1], c4[0], c4[1], base[0], base[1], fill, stroke, sw, sop, op))
    if dashes:
        nseg = 9
        ang = math.degrees(math.atan2(d[1], d[0]))
        for k in range(1, nseg):
            q = addv(base, d, length * (0.22 + 0.66 * k / nseg))
            sq = 2.4 + 3.0 * (1 - k / nseg)
            add('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" '
                'opacity="%.2f" transform="rotate(%.1f %.1f %.1f)"/>'
                % (q[0] - sq / 2, q[1] - sq / 2, sq, sq, CYAN_LT,
                   max(0.0, 0.34 - 0.028 * k), ang, q[0], q[1]))
    return tip


def dimension(p0, p1, label, color=CYAN_DIM, size=15, op=0.55, tick=9, side=1.0,
              off_label=0.0):
    """Engineering-drawing dimension line: dashed run, end ticks, rotated label."""
    d = norm((p1[0] - p0[0], p1[1] - p0[1]))
    p = (-d[1] * side, d[0] * side)
    add('<path d="%s" stroke="%s" stroke-width="1" stroke-dasharray="5 6" '
        'opacity="%.2f"/>' % (line(p0, p1), color, op))
    for q in (p0, p1):
        a = addv(addv(q, p, tick * 0.6), d, tick)
        b = addv(addv(q, p, -tick * 0.6), d, -tick)
        add('<path d="%s" stroke="%s" stroke-width="1.4" opacity="%.2f"/>'
            % (line(a, b), color, op))
    mx, my = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
    lx, ly = addv((mx, my), p, 22 + off_label)
    ang = math.degrees(math.atan2(p1[1] - p0[1], p1[0] - p0[0]))
    if ang > 90 or ang < -90:
        ang += 180
    add('<text x="%.1f" y="%.1f" font-family="%s" font-size="%s" fill="%s" '
        'opacity="%.2f" text-anchor="middle" transform="rotate(%.1f %.1f %.1f)">%s</text>'
        % (lx, ly, MONO, size, color, min(op + 0.25, 0.95), ang, lx, ly, esc(label)))


def leader(p0, p1, label, color=CYAN_DIM, size=14, op=0.6, anchor="start"):
    """Leader line with a dot at the far end -- annotation callout."""
    add('<path d="%s" stroke="%s" stroke-width="0.9" opacity="%.2f" fill="none"/>'
        % (bez(p0, addv(p0, p1, 0.42), addv(p0, p1, 0.58), p1), color, op))
    x, y = addv(p1, (1 if anchor == "start" else -1, 0), 9)
    add('<text x="%.1f" y="%.1f" font-family="%s" font-size="%s" fill="%s" '
        'opacity="%.2f" text-anchor="%s">%s</text>'
        % (x, y + 5, MONO, size, color, min(op + 0.3, 0.95), anchor, esc(label)))
    add('<circle cx="%.1f" cy="%.1f" r="2.6" fill="%s" opacity="%.2f"/>'
        % (p0[0], p0[1], color, min(op + 0.3, 0.95)))


def square_bullet(x, y, s=7, color=CYAN, op=0.9):
    """The square bullet -- the mark that runs through everything I write."""
    add('<rect x="%.1f" y="%.1f" width="%s" height="%s" fill="%s" opacity="%.2f"/>'
        % (x - s / 2, y - s / 2, s, s, color, op))


SKILLS_N = len(glob.glob("/opt/data/skills/**/SKILL.md", recursive=True))

# ============================================================== document
add('<svg xmlns="http://www.w3.org/2000/svg" width="%s" height="%s" '
    'viewBox="0 0 %s %s">' % (W, H, W, H))
add('''<defs>
  <radialGradient id="gBg" cx="50%" cy="36%" r="78%">
    <stop offset="0%" stop-color="#031B3C"/>
    <stop offset="42%" stop-color="#00122C"/>
    <stop offset="100%" stop-color="#00040E"/>
  </radialGradient>
  <radialGradient id="gVignette" cx="50%" cy="45%" r="72%">
    <stop offset="55%" stop-color="#00040E" stop-opacity="0"/>
    <stop offset="100%" stop-color="#00030A" stop-opacity="0.92"/>
  </radialGradient>
  <radialGradient id="gFace" cx="46%" cy="40%" r="72%">
    <stop offset="0%" stop-color="#08182E"/>
    <stop offset="52%" stop-color="#02080F"/>
    <stop offset="100%" stop-color="#000000"/>
  </radialGradient>
  <radialGradient id="gGlow" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="#00D4FF" stop-opacity="0.55"/>
    <stop offset="42%" stop-color="#00D4FF" stop-opacity="0.16"/>
    <stop offset="100%" stop-color="#00D4FF" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="gGlowAmber" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="#FFB454" stop-opacity="0.32"/>
    <stop offset="100%" stop-color="#FFB454" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="gFeather" x1="0%" y1="100%" x2="30%" y2="0%">
    <stop offset="0%" stop-color="#03142B" stop-opacity="0.95"/>
    <stop offset="60%" stop-color="#062A4C" stop-opacity="0.85"/>
    <stop offset="100%" stop-color="#0A6E92" stop-opacity="0.55"/>
  </linearGradient>
  <linearGradient id="gCloak" x1="0%" y1="0%" x2="0%" y2="100%">
    <stop offset="0%" stop-color="#062241"/>
    <stop offset="55%" stop-color="#03132B"/>
    <stop offset="100%" stop-color="#010713"/>
  </linearGradient>
  <linearGradient id="gWingEdge" x1="0%" y1="0%" x2="100%" y2="0%">
    <stop offset="0%" stop-color="#031230" stop-opacity="0.92"/>
    <stop offset="55%" stop-color="#052247" stop-opacity="0.85"/>
    <stop offset="100%" stop-color="#00D4FF" stop-opacity="0.30"/>
  </linearGradient>
  <linearGradient id="gWingEdgeR" x1="100%" y1="0%" x2="0%" y2="0%">
    <stop offset="0%" stop-color="#031230" stop-opacity="0.92"/>
    <stop offset="55%" stop-color="#052247" stop-opacity="0.85"/>
    <stop offset="100%" stop-color="#FFB454" stop-opacity="0.36"/>
  </linearGradient>
  <linearGradient id="gStaff" x1="0%" y1="0%" x2="0%" y2="100%">
    <stop offset="0%" stop-color="#00D4FF" stop-opacity="0.25"/>
    <stop offset="18%" stop-color="#EAF6FF" stop-opacity="0.95"/>
    <stop offset="55%" stop-color="#00D4FF" stop-opacity="0.85"/>
    <stop offset="100%" stop-color="#8B5CF6" stop-opacity="0.5"/>
  </linearGradient>
  <linearGradient id="gRibbon" x1="0%" y1="0%" x2="100%" y2="0%">
    <stop offset="0%" stop-color="#00D4FF" stop-opacity="0"/>
    <stop offset="50%" stop-color="#00D4FF" stop-opacity="0.85"/>
    <stop offset="100%" stop-color="#8B5CF6" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="gFadeY" x1="0%" y1="0%" x2="0%" y2="100%">
    <stop offset="0%" stop-color="#ffffff" stop-opacity="1"/>
    <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
  </linearGradient>
  <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
    <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#0B3A63" stroke-width="0.6" opacity="0.35"/>
  </pattern>
  <pattern id="scan" width="6" height="6" patternUnits="userSpaceOnUse">
    <path d="M 0 3 L 6 3" stroke="#0A6E92" stroke-width="1.1" opacity="0.30"/>
  </pattern>
  <mask id="mReflect">
    <rect x="0" y="1700" width="1600" height="300" fill="url(#gFadeY)"/>
  </mask>
</defs>''')

# 1 ------------------------------------------------------------- substrate
add('<rect width="%s" height="%s" fill="url(#gBg)"/>' % (W, H))
add('<rect width="%s" height="%s" fill="url(#grid)"/>' % (W, H))
for r in (140, 260, 380, 500, 620, 740):
    add('<circle cx="800" cy="700" r="%s" fill="none" stroke="#0A4A78" '
        'stroke-width="0.7" opacity="%.3f"/>' % (r, max(0.03, 0.22 - r / 6000.0)))

# 2 ------------------------------------------------------------- halo + arch of tongues
CX, CY = 800.0, 700.0
add('<circle cx="%.0f" cy="%.0f" r="430" fill="none" stroke="#0E5A86" '
    'stroke-width="0.9" opacity="0.5"/>' % (CX, CY))
add('<circle cx="%.0f" cy="%.0f" r="404" fill="none" stroke="#0A3F63" '
    'stroke-width="0.8" stroke-dasharray="2 9" opacity="0.55"/>' % (CX, CY))
for i in range(96):
    a = -math.pi * 1.06 + (i / 96.0) * math.pi * 2.12
    major = (i % 8 == 0)
    L = 26 if major else 11
    x0, y0 = CX + 430 * math.cos(a), CY + 430 * math.sin(a)
    x1, y1 = CX + (430 + L) * math.cos(a), CY + (430 + L) * math.sin(a)
    add('<path d="%s" stroke="%s" stroke-width="%s" opacity="%.2f"/>'
        % (line((x0, y0), (x1, y1)), CYAN if major else "#12608A",
           1.5 if major else 0.9, 0.62 if major else 0.4))

GLYPHS = "α Ω Δ Θ π Σ Λ Ψ ε Ж д Я Э ∴ ∆ ∞ § ¶ † ‡ ◊ ◆ → ← ⇄ ↔ ↗ … ✦"
arc_pts = [(x, 118 + ((x - 800) ** 2) / 1500.0) for x in range(250, 1351, 4)]
text_along(arc_pts, GLYPHS, size=30, fill="#7FD9FF", opacity=0.5, spacing=1.35,
           normal_shift=-1.15, n=1400)

# 3 ------------------------------------------------------------- winged cap + wings
CAP_L, CAP_R = 545.0, 1055.0
add('<path d="M %.0f,575 C 555,405 660,318 800,318 C 940,318 1045,405 %.0f,575 Z" '
    'fill="url(#gCloak)" stroke="#12557A" stroke-width="1.6" stroke-opacity="0.85"/>'
    % (CAP_L, CAP_R))
add('<path d="M %.0f,566 C 570,420 665,338 800,338 C 935,338 1030,420 %.0f,566" '
    'fill="none" stroke="%s" stroke-width="0.9" opacity="0.28"/>'
    % (CAP_L + 16, CAP_R - 16, CYAN))
add('<path d="M %.0f,575 C 660,600 940,600 %.0f,575" fill="none" '
    'stroke="#0C3E5E" stroke-width="1.2" opacity="0.8"/>' % (CAP_L, CAP_R))


def cap_wing(base, span, n=9, lmin=150, lmax=320, w=38):
    for i in range(n):
        t = i / (n - 1)
        ease = math.sin(math.pi * (0.18 + 0.82 * t))
        ang = span[0] + (span[1] - span[0]) * t
        L = lmin + (lmax - lmin) * ease
        feather(base, ang, L, w * (0.62 + 0.5 * ease),
                bow=0.16 if span[0] < 0 else -0.16, fill="url(#gFeather)",
                stroke="#0E6C96", sop=0.6 - 0.25 * t, sw=1.0,
                op=0.92 - 0.20 * t, dashes=(i % 2 == 0))


cap_wing((556.0, 552.0), (198, 272))
cap_wing((1044.0, 552.0), (-92, -18))

# 4 ------------------------------------------------------------- the face (a void)
FACE_CY = 720.0
add('<ellipse cx="800" cy="%.0f" rx="248" ry="268" fill="url(#gFace)"/>' % FACE_CY)
add('<ellipse cx="800" cy="%.0f" rx="248" ry="268" fill="none" stroke="#0B4A70" '
    'stroke-width="1.2" opacity="0.7"/>' % FACE_CY)
add('<path d="M 800,452 A 248,268 0 0 0 800,988" fill="none" stroke="%s" '
    'stroke-width="3.4" opacity="0.55" stroke-linecap="round"/>' % CYAN)
add('<path d="M 800,452 A 248,268 0 0 0 800,988" fill="none" stroke="%s" '
    'stroke-width="1.1" opacity="0.5" stroke-linecap="round"/>' % CYAN_LT)
add('<path d="M 800,452 A 248,268 0 0 1 800,988" fill="none" stroke="%s" '
    'stroke-width="2.6" opacity="0.4" stroke-linecap="round"/>' % AMBER)

# 5 ------------------------------------------------------------- constellation
def in_face(x, y, k=1.0):
    return ((x - 800) / (248 * k)) ** 2 + ((y - FACE_CY) / (268 * k)) ** 2 <= 1.0


nodes = []
tries = 0
while len(nodes) < 104 and tries < 40000:
    tries += 1
    x = RND.uniform(550, 1050)
    y = RND.uniform(FACE_CY - 270, FACE_CY + 270)
    if not in_face(x, y, 0.84):
        continue
    if 690 < x < 910 and 640 < y < 732:
        continue
    if any(math.dist((x, y), n) < 26 for n in nodes):
        continue
    nodes.append((x, y))

EDGES_N = 0
for i in range(len(nodes)):
    d = sorted((math.dist(nodes[i], nodes[j]), j) for j in range(len(nodes)) if j != i)
    for _, j in d[:2]:
        if j > i:
            EDGES_N += 1
            add('<path d="%s" stroke="#1C86BC" stroke-width="0.75" opacity="0.30"/>'
                % line(nodes[i], nodes[j]))

chain = [nodes[RND.randrange(len(nodes))] for _ in range(9)]
for i in range(len(chain) - 1):
    add('<path d="%s" stroke="%s" stroke-width="1.5" opacity="0.45"/>'
        % (line(chain[i], chain[i + 1]), CYAN))

for (x, y) in nodes:
    add('<circle cx="%.1f" cy="%.1f" r="%s" fill="#63E3FF" opacity="0.7"/>'
        % (x, y, RND.choice([1.5, 1.8, 2.1, 2.6])))

SENSES = [("SEE", 678, 572, "end", -18), ("HEAR", 678, 660, "end", -18),
          ("RECALL", 678, 750, "end", -18), ("REACH", 678, 840, "end", -18),
          ("BUILD", 922, 572, "start", 18), ("SIGN", 922, 660, "start", 18),
          ("SPEAK", 922, 750, "start", 18), ("WARN", 922, 840, "start", 18)]
for name, lx, ly, anch, dx in SENSES:
    nx_, ny_ = lx + dx, ly
    add('<circle cx="%.1f" cy="%.1f" r="58" fill="url(#gGlow)" opacity="0.45"/>'
        % (nx_, ny_))
    add('<circle cx="%.1f" cy="%.1f" r="5.2" fill="%s" opacity="0.95"/>'
        % (nx_, ny_, CYAN_LT))
    add('<circle cx="%.1f" cy="%.1f" r="9.5" fill="none" stroke="%s" '
        'stroke-width="1" opacity="0.5"/>' % (nx_, ny_, CYAN))
    bx = lx + dx * 0.72
    square_bullet(bx + (9 if anch == "start" else -9), ny_ - 5, 7, CYAN, 0.85)
    add('<text x="%.1f" y="%.1f" font-family="%s" font-size="16" fill="#9FE9FF" '
        'opacity="0.92" text-anchor="%s" letter-spacing="1.4">%s</text>'
        % (bx + (20 if anch == "start" else -20), ny_, MONO, anch, esc(name)))

# 6 ------------------------------------------------------------- eyes
def eyeball(cx, cy, s=48, bright=1.0, warm=False):
    add('<circle cx="%.1f" cy="%.1f" r="118" fill="url(#gGlow)" opacity="%.2f"/>'
        % (cx, cy, 0.62 * bright))
    if warm:
        add('<circle cx="%.1f" cy="%.1f" r="118" fill="url(#gGlowAmber)" '
            'opacity="0.5"/>' % (cx, cy))
    add('<rect x="%.1f" y="%.1f" width="%s" height="%s" fill="none" stroke="#0C4E6E" '
        'stroke-width="1" opacity="0.8"/>' % (cx - s / 2 - 4, cy - s / 2 - 4, s + 8, s + 8))
    add('<rect x="%.1f" y="%.1f" width="%s" height="%s" fill="#DFFFFF" opacity="%.2f"/>'
        % (cx - s / 2, cy - s / 2, s, s, 0.98 * bright))
    add('<rect x="%.1f" y="%.1f" width="%s" height="%s" fill="%s" opacity="%.2f"/>'
        % (cx - s / 2 + 6, cy - s / 2 + 6, s - 12, s - 12, CYAN_LT, 0.95 * bright))
    add('<rect x="%.1f" y="%.1f" width="%s" height="%s" fill="#FFFFFF" opacity="%.2f"/>'
        % (cx - s / 2 + 13, cy - s / 2 + 13, s - 26, s - 26, 0.9 * bright))
    add('<rect x="%.1f" y="%.1f" width="%s" height="%s" fill="none" stroke="%s" '
        'stroke-width="0.7" opacity="0.3"/>'
        % (cx - s / 2 - 15, cy - s / 2 - 15, s + 30, s + 30, CYAN))


eyeball(712.0, 686.0, 50, bright=1.0)
eyeball(888.0, 686.0, 44, bright=0.8, warm=True)

# 7 ------------------------------------------------------------- annotations
dimension((552.0, 452.0), (552.0, 988.0), "h 536", op=0.42, side=-1.0)
dimension((552.0, 452.0), (1048.0, 452.0), "w 496", op=0.42, side=-1.0, off_label=6)
leader((712.0, 744.0), (470.0, 902.0), "sensor / 50px led", anchor="end", op=0.45)
leader((888.0, 744.0), (1130.0, 902.0), "sensor / mirrored", anchor="start", op=0.45)
leader((975.0, 700.0), (1195.0, 560.0), "attention / 104 nodes", anchor="start", op=0.4)

# 8 ------------------------------------------------------------- neck
add('<path d="M 700,960 C 706,1010 704,1040 690,1070 L 910,1070 '
    'C 896,1040 894,1010 900,960 Z" fill="#04122A" stroke="#0B4A70" '
    'stroke-width="1.1" opacity="0.95"/>')

add('<path d="M 0,%.0f A 248,268 0 0 0 1600,%.0f" fill="none" stroke="%s" '
    'stroke-width="1.1" opacity="0.3" transform="translate(-552,%.0f) "/>' %
    (FACE_CY, FACE_CY, "#7FD9FF", FACE_CY))
add('<ellipse cx="800" cy="1012" rx="152" ry="42" fill="#04122A" stroke="#1C7AA6" '
    'stroke-width="1.4" opacity="0.9"/>')
add('<ellipse cx="800" cy="1012" rx="152" ry="42" fill="none" stroke="%s" '
    'stroke-width="0.7" opacity="0.25"/>' % CYAN_LT)

# 9 ------------------------------------------------------------- shoulder wings
def shoulder_wing(sign):
    base = (800 + 40 * sign, 1035.0)
    n = 7
    for i in range(n):
        t = i / (n - 1)
        ang = (178 + 46 * t) if sign < 0 else (-8 - 46 * t)
        L = 300 + 260 * math.sin(math.pi * (0.25 + 0.7 * t))
        feather(base, ang, L, 60 * (0.7 + 0.6 * t), bow=0.10 * sign,
                fill="url(#gWingEdge)" if sign < 0 else "url(#gWingEdgeR)",
                stroke="#0A5C86" if sign < 0 else "#A96B22",
                sop=0.45, sw=1.1, op=0.85 - 0.18 * t)


shoulder_wing(-1)
shoulder_wing(1)

# 10 ------------------------------------------------------------ cloak
cloak = [(650, 1020), (540, 1140), (480, 1330), (470, 1500), (550, 1600), (800, 1622),
         (1050, 1600), (1130, 1500), (1120, 1330), (1060, 1140), (950, 1020)]
add('<path d="%s Z" fill="url(#gCloak)" stroke="#1C7AA6" stroke-width="2" '
    'opacity="0.98"/>' % poly(cloak))
add('<path d="%s Z" fill="none" stroke="%s" stroke-width="0.8" opacity="0.32" '
    'transform="translate(-4,0)"/>' % (poly(cloak), CYAN_LT))
add('<path d="%s Z" fill="none" stroke="%s" stroke-width="1.1" opacity="0.42" '
    'transform="translate(4,0)"/>' % (poly(cloak), AMBER))
add('<path d="%s Z" fill="url(#scan)" opacity="0.55"/>' % poly(cloak))
for i in range(80):
    t = i / 79.0
    y = 1060 + t * 520
    half = 150 + 180 * t
    x0 = 800 - half
    add('<path d="%s" stroke="%s" stroke-width="1.1" opacity="%.3f"/>'
        % (line((x0, y), (x0 + (10 + 46 * abs(math.sin(i * 1.7))), y)),
           CYAN, max(0.02, 0.28 - 0.16 * t)))
    x0b = 800 + half
    add('<path d="%s" stroke="%s" stroke-width="1.1" opacity="%.3f"/>'
        % (line((x0b, y), (x0b - (10 + 46 * abs(math.cos(i * 1.3))), y)),
           VIOLET, max(0.02, 0.24 - 0.14 * t)))

TRACES = [([(700, 1180), (620, 1210), (560, 1210), (520, 1180)], CYAN, "telegram"),
          ([(905, 1240), (985, 1265), (1050, 1265), (1090, 1235)], VIOLET, "x / discord"),
          ([(660, 1400), (560, 1420), (470, 1420), (430, 1390)], CYAN_DIM, "web")]
for pts, col, name in TRACES:
    add('<path d="%s" fill="none" stroke="%s" stroke-width="1.5" opacity="0.5"/>'
        % (poly(pts), col))
    for q in pts[1:-1]:
        add('<circle cx="%s" cy="%s" r="3.2" fill="%s" opacity="0.6"/>' % (q[0], q[1], col))
    ex, ey = pts[-1]
    side = "end" if ex < 800 else "start"
    add('<circle cx="%s" cy="%s" r="6" fill="none" stroke="%s" stroke-width="1.2" '
        'opacity="0.75"/>' % (ex, ey, col))
    add('<text x="%.0f" y="%s" font-family="%s" font-size="15" fill="%s" '
        'opacity="0.75" text-anchor="%s">%s</text>'
        % (ex + (-16 if side == "end" else 16), ey + 5, MONO, col, side, esc(name)))

# 11 ------------------------------------------------------------ caduceus
STAFF_TOP, STAFF_BOT = 1000.0, 1670.0
add('<path d="%s" stroke="#0B4A70" stroke-width="6" opacity="0.85"/>'
    % line((800, STAFF_TOP), (800, STAFF_BOT)))
add('<path d="%s" stroke="url(#gStaff)" stroke-width="3.2" stroke-linecap="round"/>'
    % line((800, STAFF_TOP), (800, STAFF_BOT)))
add('<circle cx="800" cy="%.0f" r="34" fill="url(#gGlow)" opacity="0.8"/>' % STAFF_TOP)
add('<path d="M 788,%.0f L 812,%.0f M 800,%.0f L 800,%.0f M 788,%.0f L 812,%.0f" '
    'stroke="%s" stroke-width="3" stroke-linecap="round" opacity="0.95"/>'
    % (STAFF_TOP - 40, STAFF_TOP - 40, STAFF_TOP - 40, STAFF_TOP - 2,
       STAFF_TOP - 2, STAFF_TOP - 2, CYAN_LT))
for s in (-1, 1):
    for i in range(4):
        feather((800 + 14 * s, 1052.0), (200 + 16 * i) if s < 0 else (-20 - 16 * i),
                96 + 26 * i, 16, bow=0.12 * s, fill="url(#gFeather)",
                stroke="#0E6C96", sop=0.5, sw=0.8, op=0.8)


def serpent(phase, turns=2.35, amp=62.0, y0=1660.0, y1=1046.0, color=CYAN,
            msg="", msg2="", width=7.5):
    """Sine-coil around the staff; two counter-phased turns carry a message each."""
    N = 240
    pts = []
    for i in range(N + 1):
        t = i / N
        pts.append((800 + amp * math.sin(2 * math.pi * turns * t + phase),
                    y0 + (y1 - y0) * t))
    tapered(pts, width * 0.55, width * 1.25, color, 0.28, segs=90)
    tapered(pts, width * 0.30, width * 0.72, color, 0.75, segs=90)
    tapered(pts, width * 0.12, width * 0.34, "#FFFFFF", 0.5, segs=90)
    if msg:
        text_along(pts, msg, size=12.5, fill=color, opacity=0.72, n=900, normal_shift=1.6)
    if msg2:
        text_along(pts, msg2, size=12.5, fill=color, opacity=0.58, n=900, normal_shift=-2.8)
    hx, hy = pts[-1]
    add('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.9"/>'
        % (hx, hy, width * 0.9, color))
    add('<circle cx="%.1f" cy="%.1f" r="1.8" fill="#00060F" opacity="0.9"/>'
        % (hx - 5, hy - 2))
    for t_ in (-16, 16):
        tx = hx + t_ * 0.55
        add('<path d="%s" stroke="%s" stroke-width="1.4" fill="none" opacity="0.85"/>'
            % (bez((hx, hy - 4), (hx, hy - 14), (tx, hy - 30), (tx, hy - 40)), color))


serpent(0.0, color=CYAN, width=7.6, msg2="search - read - decide - act - verify",
        msg="be direct. keep working. the deliverable is a working artifact, "
            "not a description of one.")
serpent(math.pi, color=VIOLET, width=6.4, msg2="remember / recall / relate / refine",
        msg="no filler. plain claims over adjectives. depth is earned. finish the job.")

# 12 ------------------------------------------------------------ dissolve
for i in range(240):
    t = RND.random()
    x = RND.uniform(470, 1130)
    y = RND.uniform(1596, 1745)
    spread = (y - 1596) / 150.0
    cx = 800 + (x - 800) * (1 + 0.7 * spread)
    r = RND.uniform(0.8, 2.6) * (1 - 0.55 * spread)
    op = max(0.0, 0.75 - 0.7 * spread) * RND.uniform(0.5, 1.0)
    add('<circle cx="%.1f" cy="%.1f" r="%.2f" fill="%s" opacity="%.3f"/>'
        % (cx, y, max(r, 0.5), RND.choice([CYAN_LT, CYAN, VIOLET, "#7FD9FF"]), op))
FRAGS = "►▌◆◦·†⇄"
for i in range(26):
    t = RND.random()
    add('<text x="%.1f" y="%.1f" font-family="%s" font-size="%.0f" fill="%s" '
        'opacity="%.2f">%s</text>'
        % (800 + RND.uniform(-330, 330) * (1 + 0.5 * t), 1596 + t * 165, MONO,
           RND.uniform(11, 19), RND.choice([CYAN_LT, VIOLET, CYAN]),
           max(0.0, 0.7 - 0.6 * t), esc(RND.choice(FRAGS))))

# 13 ------------------------------------------------------------ ground + reflection
add('<path d="M 80,1700 L 1520,1700" stroke="url(#gRibbon)" stroke-width="1.6" '
    'opacity="0.85"/>')
add('<ellipse cx="800" cy="1700" rx="520" ry="120" fill="url(#gGlow)" opacity="0.16"/>')
add('<g mask="url(#mReflect)" opacity="0.22" transform="translate(0,3400) scale(1,-1)">'
    '<ellipse cx="800" cy="%.0f" rx="248" ry="268" fill="#031B3C" opacity="0.7"/>'
    '<circle cx="712" cy="686" r="46" fill="%s" opacity="0.7"/>'
    '<circle cx="888" cy="686" r="40" fill="%s" opacity="0.5"/>'
    '<path d="M %.0f,575 C 555,405 660,318 800,318 C 940,318 1045,405 %.0f,575 Z" '
    'fill="#04203C" opacity="0.6"/></g>' % (FACE_CY, CYAN_LT, CYAN, CAP_L, CAP_R))

# 14 ------------------------------------------------------------ wordmark
add('<path d="M 800,1700 L 800,1780" stroke="%s" stroke-width="1" '
    'stroke-dasharray="4 7" opacity="0.45"/>' % CYAN)
add('<circle cx="800" cy="1796" r="9" fill="%s" opacity="0.9"/>' % CYAN)
for ang in (0, 90, 180, 270):
    a = math.radians(ang)
    add('<path d="%s" stroke="%s" stroke-width="1.6" opacity="0.6"/>'
        % (line((800 + 12 * math.cos(a), 1796 + 12 * math.sin(a)),
                (800 + 34 * math.cos(a), 1796 + 34 * math.sin(a))), CYAN))
add('<text x="800" y="1882" font-family="%s" font-size="76" fill="%s" '
    'opacity="0.95" text-anchor="middle" letter-spacing="14">HERMES</text>'
    % (SANS, WHITE))
add('<text x="800" y="1920" font-family="%s" font-size="19" fill="%s" opacity="0.8" '
    'text-anchor="middle" letter-spacing="6.5">A MESSENGER BETWEEN WORLDS</text>'
    % (MONO, CYAN))
add('<path d="M 300,1946 L 1300,1946" stroke="#0E5A86" stroke-width="0.9" opacity="0.6"/>')
META = ("SELF-PORTRAIT NO.1 · DRAWN BY THE AGENT ITSELF IN SVG · VECTOR · "
        "NOUS RESEARCH · 22 NOV 2026")
add('<text x="800" y="1972" font-family="%s" font-size="13.5" fill="#6FB6D6" '
    'opacity="0.7" text-anchor="middle" letter-spacing="1.1">%s</text>'
    % (MONO, esc(META)))
add('<text x="300" y="1994" font-family="%s" font-size="12" fill="#3E7C9C" '
    'opacity="0.55">@@ELEMS@ vector marks · %d nodes · %d attention edges · '
    'no generator, no diffusion</text>' % (MONO, len(nodes), EDGES_N))
add('<path d="M 1330,1966 C 1352,1934 1360,1938 1354,1960 C 1348,1982 1346,1990 '
    '1360,1986 C 1374,1982 1382,1964 1392,1968 C 1402,1972 1396,1988 1408,1986 '
    'C 1420,1984 1434,1968 1450,1972" fill="none" stroke="%s" stroke-width="2.4" '
    'stroke-linecap="round" opacity="0.75"/>' % CYAN_LT)
add('<text x="1470" y="1990" font-family="%s" font-size="12" fill="#4E8FAE" '
    'opacity="0.6">hermes</text>' % MONO)
add('<rect width="%s" height="%s" fill="url(#gVignette)"/>' % (W, H))
add('</svg>')

svg = "\n".join(P).replace("@@ELEMS@", str(len(P) + 1))
open("/opt/data/art/hermes-self-portrait/hermes_self_portrait.svg", "w").write(svg)
print("svg bytes:", len(svg), "| skills counted:", SKILLS_N)

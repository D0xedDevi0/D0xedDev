import json, pathlib
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.colors import Color
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import (SimpleDocTemplate, Paragraph, Spacer, Image,
    Preformatted, PageBreak, KeepTogether, Table, TableStyle)

W, H = A4
NAVY  = Color(0.0, 0.07, 0.25)
CYAN  = Color(0.0, 0.83, 1.0)
WHITE = Color(1, 1, 1)
GREY  = Color(0.62, 0.68, 0.78)
SOFT  = Color(0.85, 0.89, 0.95)
DIM   = Color(0.42, 0.48, 0.60)

def asc(s):
    for a, b in [("\u2014","-"),("\u2013","-"),("\u2019","'"),("\u201c",'"'),
                 ("\u201d",'"'),("\u00b7","-"),("\u2026","...")]:
        s = s.replace(a, b)
    return s.encode("ascii", "ignore").decode()

def P(name, **kw):
    base = dict(fontName="Helvetica", fontSize=8.6, leading=12.2, textColor=SOFT)
    base.update(kw); return ParagraphStyle(name, **base)

TITLE = P("title", fontName="Helvetica-Bold", fontSize=34, leading=36, textColor=WHITE)
SUB   = P("sub", fontName="Helvetica-Bold", fontSize=13, leading=16, textColor=CYAN)
H2    = P("h2", fontName="Helvetica-Bold", fontSize=12, leading=15, textColor=CYAN, spaceAfter=5, spaceBefore=2)
TT    = P("tt", fontName="Helvetica-Bold", fontSize=15, leading=18, textColor=WHITE)
KV    = P("kv", fontName="Courier", fontSize=7.6, leading=11, textColor=GREY)
LBL   = P("lbl", fontName="Courier-Bold", fontSize=7.4, leading=10.5, textColor=CYAN, spaceBefore=5)
MONO  = P("mono", fontName="Courier", fontSize=6.9, leading=8.45, textColor=Color(0.88,0.92,0.98))
SMALL = P("small", fontName="Helvetica", fontSize=7.5, leading=10.4, textColor=DIM)
ROW   = P("row", fontName="Helvetica-Bold", fontSize=9.4, leading=12, textColor=WHITE)

def backdrop(cv, doc, cover):
    cv.saveState()
    cv.setFillColor(NAVY); cv.rect(0, 0, W, H, stroke=0, fill=1)
    cv.setStrokeColor(Color(0.0, 0.83, 1.0, alpha=0.06)); cv.setLineWidth(0.3)
    for x in range(0, int(W), 12): cv.line(x, 0, x, H)
    for y in range(0, int(H), 12): cv.line(0, y, W, y)
    cv.setFont("Courier", 6.4); cv.setFillColor(GREY)
    if not cover:
        cv.setStrokeColor(CYAN); cv.setLineWidth(0.7)
        cv.line(18*mm, H - 13.6*mm, W - 18*mm, H - 13.6*mm)
        cv.drawString(18*mm, H - 12.3*mm, "NEVER SLEEPS / D0XED DEV & B00M / D0XEDDEV RECORDS D0XED-002")
    cv.setFillColor(DIM)
    cv.drawRightString(W - 18*mm, 11*mm, "%d" % doc.page)
    cv.restoreState()

M = json.load(open("meta.json"))
META, PRON = M["meta"], M["pron"]
LY = pathlib.Path("lyrics"); ST = pathlib.Path("style")

DNA = ("<b>ONE NARRATOR, ALL TWELVE CUTS.</b> Calm, precise, quietly amused - a man who tells it "
 "plain and never raises his voice to be heard. The spine is East Coast and crate-rooted: chopped "
 "soul and jazz loops, hard dusty sampled drums, vinyl crackle, DJ scratch hooks. The modern weight "
 "is a tuned 808 under every kit and a cold digital synth texture the sample never had. "
 "<b>Black October</b> is the hard turn, <b>The Quiet Fortnight</b> is the heart, "
 "<b>Weight-Space</b> is the centrepiece, and <b>Rail vs Candle</b> pays off the line the record "
 "opened on - the machine never sleeps, and neither did the man.")

def cover():
    s = [Spacer(1, 20*mm), Paragraph("NEVER SLEEPS", TITLE), Spacer(1, 2*mm),
         Paragraph("D0XED DEV &amp; B00M", SUB), Spacer(1, 7*mm)]
    im = Image("art-front.png", width=138*mm, height=138*mm); im.hAlign = "CENTER"
    s += [im, Spacer(1, 7*mm),
          Paragraph("D0XEDDEV RECORDS  /  CATALOG D0XED-002  /  23 OCT - 23 NOV 2026", KV),
          Paragraph("Produced, mixed and mastered by D0XED DEV in upstate New York. "
                    "Figures measured from repo and on-chain activity.", SMALL),
          PageBreak()]
    return s

def front_matter():
    rows = [[Paragraph("#", LBL), Paragraph("TITLE", LBL),
             Paragraph("LANE", LBL), Paragraph("TIME", LBL)]]
    for n, t, lane, bpm, key, rt, bars, hook, unlock in META:
        rows.append([Paragraph(n, KV), Paragraph(t, ROW), Paragraph(lane, KV), Paragraph(rt, KV)])
    tb = Table(rows, colWidths=[9*mm, 88*mm, 60*mm, 17*mm])
    tb.setStyle(TableStyle([("VALIGN", (0,0), (-1,-1), "TOP"),
        ("BOTTOMPADDING", (0,0), (-1,-1), 4.5), ("LEFTPADDING", (0,0), (-1,-1), 0),
        ("LINEBELOW", (0,1), (-1,-2), 0.25, Color(0.0, 0.83, 1.0, alpha=0.16)),
        ("TOPPADDING", (0,0), (-1,0), 0)]))
    s = [Paragraph("THE RECORD", H2), tb, Spacer(1, 5*mm), Paragraph("THE ALBUM DNA", H2),
         Paragraph(DNA, P("dna", fontSize=8.8, leading=12.6)), Spacer(1, 4*mm),
         Paragraph("BAR / TIME MAP", H2),
         Paragraph("Bars are exact arithmetic from the runtime on the sleeve: "
                   "bars = seconds x BPM / 240, at the tempo pinned in each style field.", SMALL),
         Spacer(1, 2*mm)]
    for n, t, lane, bpm, key, rt, bars, hook, unlock in META:
        s.append(Paragraph("%s  %s - %s BPM, %s - %s bars" % (n, t, bpm, key, bars), KV))
    s += [Spacer(1, 6*mm), Paragraph("HOW TO RENDER", H2),
          Paragraph("Suno &#8594; Create &#8594; Custom. Paste STYLE into <b>Style of Music</b>, the "
            "LYRICS block (metatags and all) into <b>Lyrics</b>, and the EXCLUDE line into "
            "<b>Exclude Styles</b>. Render two takes per cut and keep the one that respects the ARC. "
            "Send the MP3 back and it gets measured - loudness, tempo, key, and whether the bars landed.",
            P("how", fontSize=8.4, leading=12)), PageBreak()]
    return s

def track(n, t, lane, bpm, key, rt, bars, hook, unlock):
    f = sorted(LY.glob(n + "-*.md"))[0]
    raw = f.read_text()
    i = raw.find("[Intro]")
    ly = asc(raw[i if i >= 0 else 0:].strip())
    st = asc((ST / ("style-" + n + ".txt")).read_text().strip())
    ex = asc((ST / ("excl-" + n + ".txt")).read_text().strip())
    spec = [Paragraph("#" + n, LBL), Paragraph(t, TT),
            Paragraph("%s BPM  /  %s  /  %s  /  %s bars" % (bpm, key, lane, bars), KV),
            Paragraph("HOOK  " + asc(hook), KV), Paragraph("UNLOCK  " + asc(unlock), KV),
            Spacer(1, 3*mm), Paragraph("STYLE  (paste into Style of Music)", LBL),
            Preformatted(st, MONO, maxLineLength=100),
            Paragraph("EXCLUDE  (paste into Exclude Styles)", LBL),
            Preformatted(ex, MONO, maxLineLength=100),
            Paragraph("LYRICS  (paste into Lyrics)", LBL)]
    s = [KeepTogether(spec), Preformatted(ly, MONO, maxLineLength=100)]
    if n in PRON:
        s += [Spacer(1, 2*mm), Paragraph("GEN NOTES  " + asc(PRON[n]), SMALL)]
    s += [PageBreak()]
    return s

def back_cover():
    im = Image("art-back.png", width=152*mm, height=152*mm); im.hAlign = "CENTER"
    return [Spacer(1, 10*mm), im, Spacer(1, 7*mm),
            Paragraph("12 cuts. One narrator. Nothing closed its eyes.", SUB),
            Spacer(1, 3*mm),
            Paragraph("D0XEDDEV RECORDS  /  CATALOG D0XED-002", KV),
            Paragraph("Produced, mixed and mastered by D0XED DEV, upstate New York. "
                      "23 OCT - 23 NOV 2026. Figures measured from repo and on-chain activity.", SMALL)]

story = cover() + front_matter()
for row in META:
    story += track(*row)
story += back_cover()
doc = SimpleDocTemplate("NEVER-SLEEPS-BOOKLET.pdf", pagesize=A4,
        leftMargin=18*mm, rightMargin=18*mm, topMargin=18*mm, bottomMargin=13*mm,
        title="NEVER SLEEPS - D0XED DEV & B00M", author="D0XED DEV",
        subject="D0XEDDEV RECORDS D0XED-002")
doc.build(story, onFirstPage=lambda c, d: backdrop(c, d, True),
                 onLaterPages=lambda c, d: backdrop(c, d, False))
import subprocess
print("pages:", subprocess.run(["python3","-c",
  "import re;d=open('NEVER-SLEEPS-BOOKLET.pdf','rb').read();print(len(re.findall(rb'/Type\\s*/Page[^s]',d)))"],
  capture_output=True, text=True).stdout.strip())

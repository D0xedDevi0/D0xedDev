#!/usr/bin/env python3
"""NEVER SLEEPS - front cover. Pixel-art NYC night scene + sleeve typography.
Every '0' gets a slash/dot so D0XED / B00M never read as DOXED / BOOM."""
from PIL import Image, ImageDraw, ImageFont
import numpy as np, cv2

F = "/opt/data/art/never-sleeps/"
TITLE=F+"BigShoulders-Bold.ttf"; SANS=F+"InstrumentSans-Bold.ttf"
MONO=F+"JetBrainsMono-Regular.ttf"; MONOB=F+"JetBrainsMono-Bold.ttf"
WHITE=(238,246,255); CYAN=(0,212,255); DIM=(158,186,220); FAINT=(122,150,186)

def font(p,s): return ImageFont.truetype(p,int(s))

def draw_tracked(d, text, x, y, f, fill, sp=0, zero=None):
    """letter-spaced draw; zero='slash'|'dot' marks each 0 so it can't read as O"""
    cx = x
    for ch in text:
        d.text((cx, y), ch, font=f, fill=fill)
        w = d.textlength(ch, font=f)
        if ch == "0" and zero:
            zf = f.size
            if zero == "slash":
                d.line([(cx+w*0.20, y+zf*0.76), (cx+w*0.80, y+zf*0.24)], fill=fill, width=max(2, int(zf/13)))
            else:
                r = max(1.5, zf*0.085)
                cxx, cyy = cx+w*0.5, y+zf*0.50
                d.ellipse([cxx-r, cyy-r, cxx+r, cyy+r], fill=fill)
        cx += w + sp
    return cx

def track_w(d, text, f, sp=0):
    return sum(d.textlength(c, font=f) for c in text) + sp*max(0, len(text)-1)

PAL = np.array([(0x00,0x12,0x40),(0x03,0x08,0x1a),(0x0a,0x1a,0x3a),(0x17,0x23,0x3d),
 (0x2c,0x3a,0x4d),(0x39,0x47,0x4e),(0x55,0x4d,0x51),(0x67,0x5c,0x5c),(0x7a,0x3b,0x34),
 (0x4a,0x26,0x20),(0xb5,0x65,0x1d),(0xff,0xb3,0x47),(0xff,0xe9,0xb0),(0x00,0xd4,0xff),
 (0x0a,0x7f,0xa8),(0xee,0xf6,0xff)], np.float32)

def block_down(a, L, k=6.0):
    lum=a.mean(axis=2); mx=cv2.dilate(lum,np.ones((5,5),np.float32))
    mask=(lum>=mx-1e-6).astype(np.float32)
    num=cv2.resize((a*mask[...,None]).astype(np.float32),(L,L),interpolation=cv2.INTER_AREA)
    den=cv2.resize(mask,(L,L),interpolation=cv2.INTER_AREA)
    mean=cv2.resize(a,(L,L),interpolation=cv2.INTER_AREA)
    hi=num/np.maximum(den,1e-6)[...,None]
    w=np.clip(den*k,0,1)[...,None]
    return mean*(1-w)+hi*w

def pixelfy(path, L=320, lift=1.0, s_curve=1.0):
    src=np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    sm=block_down(src, L, 6.0)
    if lift != 1.0 or s_curve != 1.0:            # midtone value lift so dark detail reads
        x=sm/255.0
        x=np.clip((x-0.5)*s_curve+0.5, 0, 1)**1.0
        x=np.clip(x*lift, 0, 1)
        sm=x*255.0
    idx=((sm[:,:,None,:]-PAL[None,None,:,:])**2).sum(axis=3).argmin(axis=2)
    return PAL[idx].astype(np.uint8)

def scrim(size, y0, y1, a0, a1, colour):
    W,H=size; ov=Image.new("RGBA",(W,H),(0,0,0,0)); d=ImageDraw.Draw(ov)
    for y in range(H):
        a = a0 if y<=y0 else a1 if y>=y1 else int(a0+(a1-a0)*(y-y0)/(y1-y0))
        d.line([(0,y),(W,y)], fill=colour+(a,))
    return ov

def build_front(out="/opt/data/art/east/front.png"):
    img = Image.fromarray(pixelfy("raw-rooftop.png", 320, lift=1.10, s_curve=1.22))
    img = img.resize((1600,1600), Image.NEAREST).convert("RGBA")
    img = Image.alpha_composite(img, scrim((1600,1600), 0, 760, 120, 0, (0,16,52)))
    img = Image.alpha_composite(img, scrim((1600,1600), 1180, 1600, 0, 132, (0,14,46)))
    d = ImageDraw.Draw(img)
    X = 118

    maxw, cap = 880, 258
    size = cap
    while size > 80:
        ft = font(TITLE, size)
        if max(d.textlength(w, font=ft) for w in ("NEVER","SLEEPS")) <= maxw: break
        size -= 2
    ft = font(TITLE, size); lead = int(size*0.86); y0 = 196
    for i,w in enumerate(("NEVER","SLEEPS")):
        y = y0 + i*lead
        d.text((X+4, y+5), w, font=ft, fill=(0,0,0,140))
        d.text((X, y), w, font=ft, fill=WHITE)
    ty = y0 + 2*lead                                    # ~ y 640
    ay = ty + 58                                        # artist line, given air
    mark = 26
    d.rectangle([X, ay+8, X+mark, ay+8+mark], fill=CYAN)
    ax = X + mark + 30
    ax = draw_tracked(d, "D0XED", ax, ay, font(SANS,44), WHITE, sp=4, zero="slash")
    ax = draw_tracked(d, "DEV",   ax+30, ay, font(SANS,44), WHITE, sp=4, zero="slash")
    ax = draw_tracked(d, "&",     ax+34, ay, font(SANS,44), CYAN,  sp=4)
    draw_tracked(d, "B00M",       ax+36, ay, font(SANS,44), WHITE, sp=4, zero="slash")

    ly = 1412
    d.rectangle([X, ly+7, X+26, ly+33], fill=CYAN)
    d.rectangle([X+34, ly+7, X+60, ly+33], fill=CYAN)
    draw_tracked(d, "D0XEDDEV RECORDS", X+90, ly, font(MONOB,35), WHITE, sp=3, zero="dot")
    draw_tracked(d, "DXD-002   /   BASE L2   /   2026", X, ly+58, font(MONO,28), (178,202,234), sp=2)

    bw,bh = 264,166; bx,by = 1600-X-bw, 1398
    d.rectangle([bx,by,bx+bw,by+bh], fill=(240,242,246))
    d.rectangle([bx+9,by+9,bx+bw-9,by+bh-9], outline=(10,10,12), width=4)
    yy = by+22
    for t,s,fp,zd in (("PARENTAL",33,MONOB,"dot"),("ADVISORY",33,MONOB,"dot"),("EXPLICIT CONTENT",20,MONO,None)):
        f=font(fp,s); ww=track_w(d,t,f,2)
        draw_tracked(d,t,bx+(bw-ww)/2,yy,f,(10,10,12),sp=2,zero=zd); yy+=s+13
    img.convert("RGB").save(out)
    print("front ->", out, img.size, "| title px", size, "| artist y", ay, "| title bottom", ty+d.textlength("S",font=ft))
    return out

if __name__ == "__main__":
    build_front()

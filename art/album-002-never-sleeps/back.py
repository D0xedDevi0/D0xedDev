#!/usr/bin/env python3
"""NEVER SLEEPS - back cover. Brick-portrait panel + real tracklist + credits."""
from PIL import Image, ImageDraw, ImageFont
import numpy as np, cv2, hashlib

F="/opt/data/art/never-sleeps/"
TITLE=F+"BigShoulders-Bold.ttf"; SANS=F+"InstrumentSans-Bold.ttf"
MONO=F+"JetBrainsMono-Regular.ttf"; MONOB=F+"JetBrainsMono-Bold.ttf"
NAVY=(0,18,64); INK=(3,6,14); CYAN=(0,212,255); WHITE=(238,246,255)
DIM=(158,186,220); FAINT=(118,146,182)
PANEL_H=660
PAL = np.array([(0x00,0x12,0x40),(0x03,0x08,0x1a),(0x0a,0x1a,0x3a),(0x17,0x23,0x3d),
 (0x2c,0x3a,0x4d),(0x39,0x47,0x4e),(0x55,0x4d,0x51),(0x67,0x5c,0x5c),(0x7a,0x3b,0x34),
 (0x4a,0x26,0x20),(0xb5,0x65,0x1d),(0xff,0xb3,0x47),(0xff,0xe9,0xb0),(0x00,0xd4,0xff),
 (0x0a,0x7f,0xa8),(0xee,0xf6,0xff)], np.float32)
TRACKS=[(1,"Cold Open (Thesis)","1:47","never sleeps — 23 OCT"),
        (2,"Base Rooms","3:21","agent NFTs live in Base Rooms OS"),
        (3,"Population Census","2:58","x402 population-census check"),
        (4,"Black October","4:12","the AI-platform breach wave"),
        (5,"Agent Pay","3:36","Mastercard x402 Agent Pay beat"),
        (6,"Weight-Space","5:04","weight-space programming — 3 NOV"),
        (7,"The Quiet Fortnight","6:41","7–20 NOV — the mesh keeps working"),
        (8,"Exact Parity","4:02","Rust hot path, exact top-10 parity"),
        (9,"Pin Drift","3:18","pinning the agent-identity head"),
        (10,"Signing-Key Drain","4:47","Chainflip signing-key drain"),
        (11,"Ticker Culture","3:02","GTA VI ticker culture"),
        (12,"Rail vs Candle (Outro)","7:35","gas 0.006 gwei — ETH 1,700 — 23 NOV")]

def font(p,s): return ImageFont.truetype(p,int(s))
def draw_tracked(d,text,x,y,f,fill,sp=0,zero=None):
    cx=x
    for ch in text:
        d.text((cx,y),ch,font=f,fill=fill); w=d.textlength(ch,font=f)
        if ch=="0" and zero:
            z=f.size
            if zero=="slash": d.line([(cx+w*0.20,y+z*0.76),(cx+w*0.80,y+z*0.24)],fill=fill,width=max(2,int(z/13)))
            else:
                r=max(1.5,z*0.085); d.ellipse([cx+w*0.5-r,y+z*0.5-r,cx+w*0.5+r,y+z*0.5+r],fill=fill)
        cx+=w+sp
    return cx
def tw(d,text,f,sp=0): return sum(d.textlength(c,font=f) for c in text)+sp*max(0,len(text)-1)
BOXES=[]
def reg(n,x0,y0,x1,y1): BOXES.append((n,x0,y0,x1,y1))

def block_down(a,L,k=6.0):
    lum=a.mean(axis=2); mx=cv2.dilate(lum,np.ones((5,5),np.float32))
    mask=(lum>=mx-1e-6).astype(np.float32)
    num=cv2.resize((a*mask[...,None]).astype(np.float32),(L,L),interpolation=cv2.INTER_AREA)
    den=cv2.resize(mask,(L,L),interpolation=cv2.INTER_AREA)
    mean=cv2.resize(a,(L,L),interpolation=cv2.INTER_AREA)
    hi=num/np.maximum(den,1e-6)[...,None]; w=np.clip(den*k,0,1)[...,None]
    return mean*(1-w)+hi*w
def pixelfy(path,L=320,lift=1.0,s=1.0):
    a=np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    sm=block_down(a,L,6.0); x=sm/255.0
    if s!=1.0: x=np.clip((x-0.5)*s+0.5,0,1)
    sm=np.clip(x*lift,0,1)*255.0
    return PAL[((sm[:,:,None,:]-PAL[None,None,:,:])**2).sum(axis=3).argmin(axis=2)].astype(np.uint8)

def barcode(d,x,y,w,h,seed="DXD-002"):
    d.rectangle([x-16,y-10,x+w+16,y+h+30],fill=(240,242,246))
    bits="".join(f"{b:08b}" for b in hashlib.sha256(seed.encode()).digest())
    bw=w/len(bits)
    for i,b in enumerate(bits):
        if b=="1": d.rectangle([x+i*bw,y,x+(i+1)*bw-0.4,y+h],fill=(10,10,12))
    f=font(MONO,17); t="DXD-002"; ww=d.textlength(t,font=f)
    d.text((x+(w-ww)/2,y+h+5),t,font=f,fill=(10,10,12))
    return (x-16,y-10,x+w+16,y+h+30)

def build_back(out="/opt/data/art/east/back.png"):
    W=H=1600
    art=pixelfy("raw-brick.png",320,lift=1.08,s=1.12)
    band=art[66:198,:,:]                       # eyes at y=132 -> 132-row band around the head
    img=Image.new("RGB",(W,H),NAVY); d0=ImageDraw.Draw(img)
    for y in range(H):
        t=max(0.0,(y-PANEL_H)/(H-PANEL_H))
        d0.line([(0,y),(W,y)],fill=tuple(int(NAVY[i]+(INK[i]-NAVY[i])*t) for i in range(3)))
    img.paste(Image.fromarray(band).resize((1600,PANEL_H),Image.NEAREST),(0,0))
    img=img.convert("RGBA")
    fade=Image.new("RGBA",(W,H),(0,0,0,0)); fd=ImageDraw.Draw(fade)
    for y in range(PANEL_H-170,PANEL_H+20):
        a=int(255*((y-(PANEL_H-170))/190)**1.3)
        fd.line([(0,y),(W,y)],fill=NAVY+(a,))
    img=Image.alpha_composite(img,fade)
    d=ImageDraw.Draw(img); X=110; RX=W-X

    d.rectangle([X,712,X+20,732],fill=CYAN); d.rectangle([X+26,712,X+46,732],fill=CYAN)
    e=draw_tracked(d,"D0XEDDEV RECORDS",X+76,708,font(MONOB,28),WHITE,sp=3,zero="dot")
    reg("label",X,708,e,736)
    t="CATALOG DXD-002"; f=font(MONO,23); w=tw(d,t,f,sp=2)
    draw_tracked(d,t,RX-w,712,f,DIM,sp=2); reg("catalog",RX-w,712,RX,738)
    d.line([(X,780),(RX,780)],fill=CYAN+(180,),width=3)
    ft=font(TITLE,86); wt=tw(d,"NEVER SLEEPS",ft,sp=3)
    draw_tracked(d,"NEVER SLEEPS",X,802,ft,WHITE,sp=3); reg("backtitle",X,802,X+wt,902)
    fa=font(SANS,40); ar="D0XED DEV & B00M"; wa=tw(d,ar,fa,sp=4)
    draw_tracked(d,ar,RX-wa,850,fa,CYAN,sp=4,zero="slash"); reg("backartist",RX-wa,850,RX,897)
    draw_tracked(d,"TRACKLIST",X,922,font(MONO,25),CYAN,sp=8); reg("tlhead",X,922,X+220,952)
    d.line([(X,964),(RX,964)],fill=CYAN+(110,),width=2)
    f_num=font(MONOB,26); f_ttl=font(SANS,31); f_tm=font(MONO,27); f_sub=font(MONO,19)
    COLW=655; GAP=70; ROW=74
    for i,(num,title,tm,sub) in enumerate(TRACKS):
        col=i//6; bx=X+col*(COLW+GAP); y=990+(i%6)*ROW
        d.text((bx,y+2),f"{num:02d}",font=f_num,fill=CYAN)
        d.text((bx+58,y-2),title,font=f_ttl,fill=WHITE)
        wtm=d.textlength(tm,font=f_tm)
        d.text((bx+COLW-wtm,y+4),tm,font=f_tm,fill=DIM)
        lx=bx+58+d.textlength(title,font=f_ttl)+14; ly=y+26
        while lx < bx+COLW-wtm-16:
            d.line([(lx,ly),(min(lx+5,bx+COLW-wtm-16),ly)],fill=FAINT+(150,),width=2); lx+=13
        d.text((bx+58,y+38),sub,font=f_sub,fill=FAINT)
        reg(f"trk{num}",bx,y,bx+COLW,y+ROW-6)
    d.line([(X,1450),(RX,1450)],fill=CYAN+(90,),width=2)
    draw_tracked(d,"PRODUCED, MIXED & MASTERED BY D0XED DEV — THE DEN, UPSTATE NY",X,1466,font(MONO,18),DIM,sp=1,zero="dot")
    draw_tracked(d,"FIGURES MEASURED FROM REPO + ON-CHAIN ACTIVITY · 23 OCT → 23 NOV 2026 · NFA · DYOR",X,1492,font(MONO,18),FAINT,sp=1)
    reg("credits",X,1466,1240,1516)
    reg("barcode",*barcode(d,1256,1462,210,44))
    bad=[]
    for i in range(len(BOXES)):
        for j in range(i+1,len(BOXES)):
            n1,a1,b1,c1,d1=BOXES[i]; n2,a2,b2,c2,d2=BOXES[j]
            if a1<c2 and a2<c1 and b1<d2 and b2<d1: bad.append((n1,n2))
    img.convert("RGB").save(out)
    print("back ->",out,"| bottom margin",1600-1536,"| collisions:",bad if bad else "none")

if __name__=="__main__": build_back()

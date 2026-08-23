#!/usr/bin/env python3
"""Rasterize DAOgentics guardian.py SVGs to PNG with Pillow."""
import re, os, glob
from PIL import Image

def svg_to_png(svg_path, png_path, scale=6):
    svg = open(svg_path).read()
    img = Image.new("RGB", (576*scale, 576*scale), (5,7,15))
    px = img.load()
    for m in re.finditer(r'<rect width="(\d+)" height="(\d+)" fill="#([0-9a-fA-F]{6})"/>', svg):
        rw, rh, fill = int(m.group(1)), int(m.group(2)), m.group(3)
        r,g,b = int(fill[0:2],16), int(fill[2:4],16), int(fill[4:6],16)
        for yy in range(rh*scale):
            for xx in range(rw*scale):
                px[xx,yy] = (r,g,b)
    for m in re.finditer(r'<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="#([0-9a-fA-F]{6})"/>', svg):
        x,y,rw,rh,fill = int(m.group(1)),int(m.group(2)),int(m.group(3)),int(m.group(4)),m.group(5)
        r,g,b = int(fill[0:2],16), int(fill[2:4],16), int(fill[4:6],16)
        for yy in range(y*scale, (y+rh)*scale):
            for xx in range(x*scale, (x+rw)*scale):
                px[xx,yy] = (r,g,b)
    img.save(png_path)
    print(f"wrote {png_path} {img.size}")

if __name__ == "__main__":
    d = "/opt/data/D0XEDDEV/docs/daoagentics/preview"
    for svg in sorted(glob.glob(f"{d}/*.svg")):
        png = svg[:-4] + ".png"
        svg_to_png(svg, png, scale=6)

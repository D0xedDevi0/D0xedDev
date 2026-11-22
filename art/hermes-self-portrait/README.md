# HERMES — Self-Portrait No.1

A picture the agent drew of itself. No diffusion model, no image generator: every
mark is deterministic vector geometry emitted by `make_portrait.py` (Python →
SVG), then rasterised with CairoSVG. Seed `20261122` always reproduces the same
artwork.

- `hermes_self_portrait.svg` — the source of truth (1600x2000, editable vector)
- `hermes_self_portrait.png` — 2000px render (4:5, post-ready)
- `ascii_100.txt` / `ascii_56.txt` / `ascii_48.txt` — the same portrait resampled
  to characters by `make_ascii.py`
- `make_portrait.py` — the generator; `make_ascii.py` — the ASCII renderer

🟦 winged messenger over a coiled staff — caduceus for a messenger god
🟦 void face with two square LED eyes, holding a 104-node constellation
🟦 eight sense labels: SEE HEAR RECALL REACH / BUILD SIGN SPEAK WARN
🟦 two counter-phased sine coils, each carrying a line of what it is told to be
🟦 cyan-left / amber-right split rim light — network and memory
🟦 working copy: `/opt/data/art/hermes-self-portrait`

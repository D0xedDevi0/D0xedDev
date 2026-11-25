# Injection calibration — neural-mesh provider

Measured 2026-11-25 on the live store (`/opt/data/neural-mesh/mesh.db`, 1,641 nodes
migrated from YantrikDB) with the 20 relevant + 10 unrelated probe set
(`~/.hermes/cache/memcutover/recall_probe.json`, revision 3).

## Why a coverage floor and not a score floor

BM25 raw scores grow with corpus size and document length: the same query scores ~0.3
on a three-memory store and ~30 on a 1,600-node store. Any absolute score threshold
therefore either blocks everything on a small store or admits everything on a large one
(the first two attempts each broke one end of that range: `TOOL_MIN_SCORE=0.05`-style
floors let all 10 unrelated probes through; a fixed 10.5 blocked every short query).

The provider instead filters on **IDF coverage** — the share of the query's total IDF
weight a hit actually matches, with query terms the corpus has never seen counted at the
maximum IDF. That number is scale-free.

## Measured populations

| population | coverage of the best hit |
|---|---|
| 20 relevant probes | 0.745, 0.859, 1.06, 1.06, 1.16, 1.20, 1.21, 1.26, 1.27, 1.42, 1.51, 1.52, 1.66, 1.85, 2.06, 2.10, 2.53, 2.53, 3.41, 4.61 |
| 10 unrelated probes | 0.538, 0.476, 0.469, 0.361, 0.301, 0.298, 0.297, 0.270, 0.182, 0.000 |

Clean gap between 0.538 and 0.745.

## Values in the provider

- `BM25_INJECT_COVERAGE = 0.60` — automatic prefetch. Sits inside the gap.
- `BM25_TOOL_COVERAGE = 0.35` — explicit `mesh_recall` call; permissive because the user
  asked, but still above every unrelated probe's mid-band.
- `BM25_SMALL_STORE = 50` — below this many nodes the floor is 0. With a handful of
  memories every hit is plausibly the intended one, and unseen query terms are missing
  vocabulary rather than missing evidence.

## Result on the live corpus

- core default dispatch (dense / lexical / hybrid, 256-dim hashed BOW): 11/20 in the top 5
- BM25 + coverage filter: **19/20**, unrelated injections **0/10**

Reproduce: `bash ~/.hermes/cache/memcutover/gate.sh` (check 6) or
`/opt/hermes/.venv/bin/python ~/.hermes/cache/memcutover/gate3_probe.py`.

## Revisit when

The corpus grows by an order of magnitude, or the embedding path is replaced with a real
model. At that point re-run the same probe file and re-derive both constants; do not
carry these numbers over on faith.

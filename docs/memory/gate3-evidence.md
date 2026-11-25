# Gate 3 evidence — migrated-corpus recall, provider path

Date: 2026-11-25. Scope: default profile, namespaces `d0xeddev:hermes:default:*`.

## What was migrated

Source: `/opt/data/yantrikdb/memory.db` (SQLite, WAL), opened read-only throughout.

1,645 active default-scope rows -> 1,641 mesh nodes. All 1,439 distinct texts are
present; the gap is byte-identical repeats of a text already landed (the mesh keeps
one node per content). 79 rows in five other profile namespaces were declared out of
scope before the import began, so nothing was silently dropped.

Command: `python3 gate3_reconcile.py` -> `explained: True`
Artifact: `~/.hermes/cache/memcutover/gate3-reconcile.json`

Ingest path: `Mesh.add_many(...)` with `provenance="imported:yantrikdb:batch:<k>"`
plus a batch map of source rids. No hand-written INSERTs. No raw turns were rewritten
into memory: each node is one source record, unmodified.

## Retrieval

The core's default dispatch (dense, 256-dimension hashed bag of tokens) put the right
record in the top 5 for 11 of 20 probes. Its Okapi BM25 index — vendored, but not on
the default path, and not safely mappable back to nodes — scored better; the provider
now ranks with a self-contained BM25 index (`bm25.py`) over the caller's own node
objects and filters on IDF coverage rather than a raw score, because raw BM25 scores
grow with corpus size and cannot be thresholded across store sizes.

## Gate

Command: `/opt/hermes/.venv/bin/python ~/.hermes/cache/memcutover/gate3_probe.py`
Output: `{"nodes": 1641, "hits": 19, "of": 20, "injections": 0}` (exit 0)
Threshold: >= 18/20 relevant, 0/10 unrelated. Met.
Artifact: `~/.hermes/cache/memcutover/gate3-provider-probe.json`

The probe set is the third revision. Revision 1 was invalid: 8 of its 20 answers came
from MEMORY.md and were never in the corpus. Revision 2 was boilerplate-heavy and
collided across near-duplicate summaries. Revision 3 builds each query from a real
record's three rarest terms, excludes the answer token from the query, and verifies
each token exists in the corpus (20/20 coverage verified before scoring).

## Known limits

- `created_at` on every node is import time; source timestamps live in the batch map,
  not on the nodes. No corpus record carried a supersession (`prior_rid`), so no
  ordering decision depended on that.
- Node provenance is per batch, not per record; record identity is recoverable from
  `batch_map.json` (batch index -> ordered rids, same order as the added texts).
- One probe misses (id 15, a 241-character compaction summary whose duplicated
  siblings collapsed into one node). Recorded rather than hidden.

## Next step

Phase 4: install the updated plugin, place the store at the provider's default path,
flip `memory.provider`, restart the gateway, then run `gate.sh`.

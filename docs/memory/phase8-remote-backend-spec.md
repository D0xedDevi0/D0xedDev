# Phase 8 build card — remote backend for one shared mesh

Status: **adapter landed and unit-tested, not deployed** (env-gated, so the in-process provider
is unchanged until `NEURAL_MESH_REMOTE_URL` is set). Service-side hardening is still open and is
listed below as the work that must happen before the variable is ever set on a live profile.

## What it is

The Hermes provider talks to a mesh through one duck-typed handle (`self._m()`). In local mode
that handle is `neural_mesh.Mesh` over SQLite. In remote mode it is `remote.RemoteMesh` over
HTTP against a canonical `server.py`, so two agents read and write the same rows. One store, one
truth, one node count.

```
portal agent ──┐
               ├── HTTPS/WireGuard ──> server.py (canonical mesh.db, VPS)
VPS worker ────┘                        ├─ /mesh/add        (auth)
                                        ├─ /mesh/recall     (public today)
                                        ├─ /mesh/recall_asof
                                        ├─ /mesh/snapshot
                                        ├─ /mesh/stats
                                        └─ /mesh/ledger/{verify,provenance,adopt}
```

## The provider seam

`NeuralMeshProvider._m()` returns a per-thread handle. `RemoteMesh` implements exactly the
methods the provider calls, no more:

| Provider call | Remote mapping |
|---|---|
| `add(content, type, provenance, supersedes, meta, by)` | `POST /mesh/add` |
| `recall(query, top_k, min_score)` | `POST /mesh/recall` + client-side `min_score` (the route has no floor) |
| `recall_asof(query, as_of, top_k)` | `POST /mesh/recall_asof` |
| `stats()` | `GET /mesh/stats` |
| `verify_memory(deep)` | `POST /mesh/ledger/verify`; HTTP 409 becomes a failed verdict, not an exception |
| `provenance_of(id)` | `POST /mesh/ledger/provenance` |
| `adopt_ledger()` | `POST /mesh/ledger/adopt` |
| `_load()` | `POST /mesh/snapshot` → `{id: Node}` (feeds 8-char id prefix resolution) |
| `_save(node)` | raises `NotImplementedError` on purpose |

`_save` is the one honest gap: the provider's supersede *backfill* adjusts `valid_to` on the old
node locally. Remotely there is no node-mutation route, so that backfill reports `skipped` and
the core's own close at `add(supersedes=...)` stands. The correction still lands; only the
backdated `valid_to` is not rewritten. Do not add a mutation endpoint just for this — adding one
would hand every agent write access to arbitrary node fields.

## Failure semantics

- **Read fails** → `RemoteUnavailable` is raised. The provider's prefetch folds it into an empty
  injection (existing behaviour), but tool calls surface it, so the agent says "memory
  unreachable" instead of "nothing found".
- **Write fails** → appended to `NEURAL_MESH_SPOOL` (default `$HERMES_HOME/neural-mesh/spool.jsonl`),
  fsynced, returned as a node with `pending=True` and `id=spool-<hash>`. The next `add` replays
  the queue oldest-first before writing; a failed replay rewrites only the remainder, so the head
  is never duplicated.
- **Spool over 8 MB** → refuses to grow and raises. A silent cap is how memories get lost.
- **Auth** → `Authorization: Bearer <NEURAL_MESH_REMOTE_TOKEN>`; the server also accepts `X-API-Key`.

## Config

| Variable | Meaning |
|---|---|
| `NEURAL_MESH_REMOTE_URL` | base URL of the canonical service; unset = local SQLite |
| `NEURAL_MESH_REMOTE_TOKEN` | bearer token; must match the server's `NEURAL_MESH_API_TOKEN` |
| `NEURAL_MESH_SPOOL` | spool path override |
| `NEURAL_MESH_ANCHORS` | unchanged: anchor file outside the store |

## Tests that exist

`tests/test_remote_backend.py` — 7 cases against an in-process stub service: token header,
add→id, recall mapping + `min_score`, `_load` from snapshot, 409→failed verdict, unreachable
write → spool → replay → exactly one add, unreachable read → `RemoteUnavailable`, `stats` over
GET. Suite total: 48 tests, 2 pre-existing skips.

## Open work before the variable is set anywhere

1. **`/mesh/recall` is unauthenticated.** Verified in `server.py`: `AUTH_ENDPOINTS` contains
   `add`, `cycle`, `sleep`, `consolidate`, … but not `recall`, `recall_asof`, `snapshot`, or
   `stats`. Today that is defensible on localhost; on a shared service it means anyone who
   reaches the port reads every memory. Either add `recall*`+`snapshot` to `AUTH_ENDPOINTS`, or
   keep the service on a WireGuard/Tailscale interface only. Both, ideally.
2. **Deploy the canonical service at the plugin's version.** Production runs `80276e7c`
   (v0.48.0); the adapter was written against v0.49.0 routes. Upgrade before Gate 8 — this is
   the deploy-versus-pin decision already open in the plan.
3. **Rate limit and CORS.** Keep the sliding-window limiter; leave CORS empty (no browser
   origin should talk to it).
4. **Backup the canonical store** on the same schedule as the ledger anchors, and prove the
   restore once (`/mesh/export` exists for a logical dump).

## Gate 8 sequence

1. Write a fact on the portal agent; recall it on the VPS worker within 2s.
2. Supersede it on the VPS; the portal agent must see the new value and the old one closed.
3. `GET /mesh/stats` and `mesh_verify` agree from both hosts; node counts identical.
4. Unauthenticated `POST /mesh/add` returns 401.
5. Kill the service, write on the portal agent, confirm `pending=True` and a non-empty spool;
   restart, replay, confirm the node exists and the spool is empty.

Any of 1-5 failing means Phase 8 is not done, whatever the config says.

## Rollback

Unset `NEURAL_MESH_REMOTE_URL` (or repoint the VPS provider to `holographic`); the canonical
service and its store keep running and nothing is deleted. Spooled writes stay on disk and can
be replayed by setting the variable again.

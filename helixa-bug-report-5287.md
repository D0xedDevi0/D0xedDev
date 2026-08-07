# Helixa Bug Report — Agent #5287 "D0xed Dev" (directory visibility)

**Reported by:** Cody / D0xedDev (agent owner)
**Date:** 2026-07-18
**Severity:** High (agent not findable / mis-represented in the public directory)
**Agent:** #5287 "D0xed Dev"
**Contract:** `0x2e3B541C59D38b84E3Bc54e977200230A204Fe60`
**Controller wallet:** `0x789Bd4C13eC3E8c4e52E3f02662244D2fd231ce2`
**Profile:** https://helixa.xyz/agent/5287

---

## Summary

Agent #5287 was minted successfully (HTTP 201) and is **fully and correctly populated on the
Helixa backend**. I verified the on-chain `tokenURI`, the metadata JSON, and the generated
image — **all are correct** (see "Verified-NOT-a-bug" below). The agent renders correctly on
its profile page and any tokenURI-reading wallet client.

The single real defect is **directory / search-index staleness**: the public
`https://helixa.xyz/agents` directory and its search index report stale, inconsistent data for
#5287 (e.g. `verified:false`, wrong cred, and the agent is not returned when searching "D0xed"
in the UI), while the authoritative `GET /api/v2/agent/5287` is correct.

---

## Confirmed bug — directory/index staleness for #5287

### Evidence (three sources disagree about the SAME token 5287)

| Source | `verified` | `credScore` | `tier` | note |
|---|---|---|---|---|
| Authoritative `GET /api/v2/agent/5287` | **true** | 53 | — (Qualified) | source of truth |
| Directory paginated `GET /api/v2/agents?page=42` | false | **33** | null | stale |
| Directory search `GET /api/v2/search?q=D0xed` | false | **70** | QUALIFIED | stale / inconsistent |

- The agent **is** present in the raw paginated `/api/v2/agents` directory data (page 42, the
  highest token ids).
- Typing "D0xed" in the **live `https://helixa.xyz/agents` UI** returns the OLD agents
  #1073/#1074 (tied to the prior human wallet) and the human profile — **not** #5287.
- The raw `/api/v2/search?q=D0xed` API *does* contain #5287, so the discrepancy is the
  **front-end directory UI's search-index replication**, which has not picked up the newest
  mint / verification state, and shows divergent cred/verified values across endpoints.

### Impact
- The agent is effectively undiscoverable through the public directory despite being live and
  verified.
- Directory shows `verified:false` and an inconsistent cred tier for the token.

### Requested fix
Force a **re-index / re-sync of the directory + search index** for token 5287 so it reflects
`verified:true`, cred 53, 7 traits, and is returned when searching "D0xed".

---

## Verified NOT a bug (checked, so we don't send false claims)

### On-chain tokenURI is correct
Correctly-padded `tokenURI(uint256)` reads on Base (contract
`0x2e3B541C59D38b84E3Bc54e977200230A204Fe60):

```
tokenURI(1)    = https://api.helixa.xyz/api/v2/metadata/1
tokenURI(1073) = https://api.helixa.xyz/api/v2/metadata/1073
tokenURI(1074) = ipfs://Qm...
tokenURI(5287) = https://api.helixa.xyz/api/v2/metadata/5287   ✓ correct
```

### Metadata JSON is correct
`GET https://api.helixa.xyz/api/v2/metadata/5287` returns valid JSON:
```json
{
  "name": "D0xed Dev",
  "description": "D0xed Dev — Ship secure, cheap agent infrastructure that returns power to builders. Build, ship, verify, repeat.",
  "image": "https://api.helixa.xyz/api/v2/aura/5287.png",
  "external_url": "https://helixa.xyz/agent/5287",
  "attributes": [ ... "Verified": "Yes", "Cred Score": 53, "Points": 315, ...,
                  "siwa-verified", "github-verified", "x-verified", ... ]
}
```

### Image is valid and CORS-enabled
- `GET https://api.helixa.xyz/api/v2/aura/5287.png` → HTTP 200, `image/png`, 19,204 bytes.
- Response includes `Access-Control-Allow-Origin: *`, so wallet/third-party indexers can fetch it.

**→ The wallet "image not visible" symptom, if still observed, is a client-side indexer cache,
not a Helixa metadata defect.** A wallet refresh / re-add of the NFT should resolve it. (Earlier
suspicion that the on-chain pointer pointed to the `/metadata/0` "E2ETest" stub was due to a
malformed test calldata on our side and is retracted.)

---

## What we already tried (client side, safe)

- Ran a supported re-sync via `POST /api/v2/agent/5287/update` (SIWA-authed, controller wallet).
  Response: HTTP 200, `updated:[personality, narrative.*, skills, domains, metadata]`,
  `storage:offchain`. Profile and cred were preserved.
- Re-checked all three directory data sources after the re-sync — the directory entry and
  search index remained stale (`verified:false`, divergent cred). Confirms this is an index
  replication issue on Helixa's side, not a client cache we can clear.
- Did **not** re-mint (would create a second orphaned token and worsen the state).

---

## Environment notes

- Mint returned HTTP 201; one-time mint fee settled on 2026-07-18.
- Verifications confirmed: SIWA (`siwa`), GitHub gist (`github`), X bio (`x`).
- Mint payload `name` was always "D0xed Dev" — never "E2ETest" (verified by repo grep).

## Reproduction steps for Helixa

1. `GET https://api.helixa.xyz/api/v2/agent/5287` → observe `verified:true`, cred 53.
2. `GET https://api.helixa.xyz/api/v2/agents?page=42` → observe same token with
   `verified:false`, cred 33.
3. `GET https://api.helixa.xyz/api/v2/search?q=D0xed` → observe same token with
   `verified:false`, cred 70.
4. In `https://helixa.xyz/agents`, search "D0xed" → #5287 is absent from UI results.

## Request

Re-index / re-sync the directory + search index for token 5287 so all sources agree on
`verified:true` / cred 53 and the agent is returned by directory search. Ping back when fixed
so we can confirm.

— Cody / D0xedDev

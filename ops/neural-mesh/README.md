# NEURAL_MESH identity registry — pin and enforcement ops

One problem: ledger entries carry a label (`agent_id`) and, when signed, an
address. A signature proves *a* key wrote the entry. Only a binding proves whose
label it was written under.

## What lives where

- Registry (append-only, signed, `label -> EVM address`): `dev-vps:/var/lib/neural-mesh/identities.jsonl`
- Independent head pin: `dev-vps`'s registry is checked against a pin retained on a **different** host — the Hermes agent host at `/opt/data/neural-mesh-identity-pin.json`, mirrored here as `identity-pin.json`. Never re-pin from the registry under suspect.
- Enforcement (v0.48.0+): the deployed service reads `NEURAL_MESH_IDENTITY_REGISTRY` and `NEURAL_MESH_IDENTITY_HEAD` from `/opt/data/NEURAL_MESH/.env`. With them set, `/mesh/ledger/verify` resolves each signed entry's label through the registry before reporting `ok`:
  - label bound to a different address -> hard failure (`kind: binding`)
  - registry missing/unreadable/not verifying, or head != pin -> also a failure (fails closed)
  - label nobody is bound to -> advisory (`unbound_signed`, `unbound_labels`), never silently trusted
  - unsigned rows are never binding-checked and stay counted separately

## Watchdog

`pin-drift-check.sh` — silent when everything is in order, prints exactly one
alert block otherwise, and exits 0 either way (a printed report must not also
trip the engine's error path; non-zero is reserved for dying before it can
speak). Two phases:

1. the registry head on `dev-vps` versus the pin retained here (via the read-only
   `scripts/verify_identity_registry.py`),
2. the **live** service actually consuming that registry (reads
   `/mesh/ledger/verify`; catches "the binding was switched off" and "the ledger
   now fails for another reason").

Scheduled daily at 09:00 America/New_York as Hermes cron job `86f5e7829bf1`,
delivering to the owner's chat.

Reproduce the alert paths without touching production:

```bash
python3 -c "import json;d=json.load(open('identity-pin.json'));d['current_head']='deadbeef'+'0'*56;json.dump(d,open('/tmp/badpin.json','w'))"
NEURAL_MESH_PIN_FILE=/tmp/badpin.json bash pin-drift-check.sh   # phase 1 alert
NEURAL_MESH_VERIFY_PORT=9 bash pin-drift-check.sh              # phase 2 alert (dead port)
PIN_DRIFT_ALWAYS=1 bash pin-drift-check.sh                     # print the OK reports
```

## Proof that enforcement has teeth

`binding-enforcement-proof.py` — run it **on the registry host**; it works on a
copy of the live database and never touches the live path. Exit 0 requires:

- BASE: real registry + pinned head verifies, labels bound
- NEG1: foreign head pin refused
- NEG2: an internally valid registry (correctly signed, head matching) binding
  `self` to a different key than the one that signed the rows is refused at the
  first signed entry — the signature is real, the label claim is not
- NEG3: signed rows under an unbound label are reported, not accepted silently

```bash
set -a; . /opt/data/NEURAL_MESH/.env; set +a
python3 ops/neural-mesh/binding-enforcement-proof.py
```

## Adding a binding (deliberate act)

1. The new address signs `IdentityRegistry.challenge(label, address, ledger_genesis, expected_head, revision)`; bind it on the registry host, passing the currently pinned head as `expected_head`.
2. Retain the returned `record_hash` through an independent channel (append it to the pin's `pins`/history here and on the Hermes host).
3. Update `NEURAL_MESH_IDENTITY_HEAD` in `/opt/data/NEURAL_MESH/.env` and restart `neural-mesh.service`.
4. Run the drift check; it must stay silent. Never skip step 2 — a binding whose head is not recorded independently cannot be told from a rewrite later.

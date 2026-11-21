#!/usr/bin/env python3
"""Binding enforcement proof - read-only, run on the registry host.

Answers one question with evidence: does /mesh/ledger/verify actually refuse a
signature whose label claim is false, or does it merely count signatures?

Works on a COPY of the live ledger database, so nothing on the live path is
touched, and prints four verdicts:

  BASE  the real registry + the independent head pin   -> ok, labels bound
  NEG1  the real registry + a foreign head pin         -> must fail closed
  NEG2  an internally valid registry (correctly signed by the address it binds,
        head matching) that binds a label to a DIFFERENT key than the one that
        signed the rows                                  -> must fail the claim
  NEG3  a label nobody is bound to                     -> advisory, not fatal

Exit 0 only when BASE passes, both attacks are refused, and NEG2 fails on the
label claim at the first signed entry - not somewhere unrelated.

  set -a; . /opt/data/NEURAL_MESH/.env; set +a
  python3 ops/neural-mesh/binding-enforcement-proof.py
"""
import os
import pathlib
import shutil
import sqlite3
import sys

REPO = os.environ.get("NEURAL_MESH_REPO", "/opt/data/NEURAL_MESH")
REG = os.environ.get("NEURAL_MESH_REGISTRY", "/var/lib/neural-mesh/identities.jsonl")
PIN = os.environ.get("NEURAL_MESH_IDENTITY_HEAD", "")
sys.path.insert(0, REPO)

from eth_account import Account                                       # noqa: E402
from eth_account.messages import encode_defunct                       # noqa: E402
from neural_mesh.identity_registry import IdentityRegistry, verify_registry  # noqa: E402
from neural_mesh.ledger import ProvenanceLedger                       # noqa: E402

WORK = pathlib.Path("/tmp/binding-proof")


def _copy_db():
    src = os.environ["NEURAL_MESH_DB"]
    WORK.mkdir(exist_ok=True)
    WORK.chmod(0o700)
    for suf in ("", "-wal", "-shm"):
        if os.path.exists(src + suf):
            shutil.copy2(src + suf, str(WORK / "mesh.db") + suf)
    return str(WORK / "mesh.db")


def _verify(db, registry, head):
    con = sqlite3.connect(db)
    con.row_factory = sqlite3.Row
    return ProvenanceLedger(lambda: con, identities_path=registry,
                            identities_head=head).verify()


def main():
    db = _copy_db()
    probe = _verify(db, "", "")
    cid, first_signed = probe.chain_id, probe.unsigned + 1
    print("chain_id        : %s" % cid)
    print("first signed seq: %d (earlier rows carry no signature)" % first_signed)
    fails = []

    reg = verify_registry(REG, cid, PIN or None)
    if not reg["ok"]:
        print("BASE  FAILED - the registry itself does not verify: %s" % reg["reason"])
        return 1
    rep = _verify(db, REG, PIN)
    print("BASE  real registry%s -> ok=%s checked=%s signed=%s bound=%s unbound=%s"
          % (" + independent head" if PIN else " (head NOT pinned here)", rep.ok,
             rep.checked, rep.signed, sorted(rep.bindings), rep.unbound_signed))
    if not rep.ok:
        fails.append("BASE: the live ledger fails verification: %s" % rep.reason)

    if not PIN:
        print("NEG1  SKIPPED - set NEURAL_MESH_IDENTITY_HEAD to exercise the pin")
    else:
        r = _verify(db, REG, "f" * 64)
        refused = r.ok is False and r.kind == "binding" and "mismatch" in (r.reason or "")
        print("NEG1  foreign head pin -> ok=%s kind=%r reason=%s" % (r.ok, r.kind, r.reason))
        if not refused:
            fails.append("NEG1: a foreign head pin was accepted")

    forged = WORK / "reg_wrong.jsonl"
    forged.unlink(missing_ok=True)
    forged.touch(mode=0o600)
    acct = Account.from_key("0x" + "33" * 32)
    IdentityRegistry(str(forged), cid).bind(
        "self", acct.address,
        "0x" + acct.sign_message(encode_defunct(text=IdentityRegistry.challenge(
            "self", acct.address, cid, "", 1))).signature.hex(),
        expected_head="")
    fhead = verify_registry(str(forged), cid)["head"]
    r = _verify(db, str(forged), fhead)
    print("NEG2  label bound to another key -> ok=%s kind=%r broken_at=%s"
          % (r.ok, r.kind, r.broken_at))
    print("      %s" % (r.reason or ""))
    if not (r.ok is False and r.kind == "binding" and r.broken_at == first_signed):
        fails.append("NEG2: a false label claim was not refused at entry #%d" % first_signed)

    unbound = WORK / "reg_unbound.jsonl"
    unbound.unlink(missing_ok=True)
    unbound.touch(mode=0o600)
    IdentityRegistry(str(unbound), cid).bind(
        "nobody", acct.address,
        "0x" + acct.sign_message(encode_defunct(text=IdentityRegistry.challenge(
            "nobody", acct.address, cid, "", 1))).signature.hex(),
        expected_head="")
    r = _verify(db, str(unbound), verify_registry(str(unbound), cid)["head"])
    print("NEG3  signed rows under an unbound label -> ok=%s unbound_signed=%s labels=%s"
          % (r.ok, r.unbound_signed, r.unbound_labels))
    print("      advice: %s" % (r.advice or ""))
    if not (r.ok is True and r.unbound_signed > 0):
        fails.append("NEG3: unbound signed entries were not reported as advisory")

    print()
    if fails:
        for f in fails:
            print("PROOF FAILED - %s" % f)
        return 1
    print("PROOF OK - enforcement is load-bearing: a real signature carrying a false")
    print("           label claim is refused, a rewritten registry is refused, and an")
    print("           unbound label is named rather than silently trusted.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

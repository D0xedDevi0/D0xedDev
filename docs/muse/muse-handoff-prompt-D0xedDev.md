# PASTE THIS INTO MUSE'S CHAT — with `muse-handoff-ultimate-D0xedDev.md` attached

---

yo — new drop, and it's the **last one for a while**. Read it, then apply it.

`muse-handoff-ultimate-D0xedDev.md` is now the **single live authority** for you. It folds in the
satellite contract, the voice pack, and addendum 1 — those three are marked SUPERSEDED and you should
cite them never. Keep them, forget them.

**What I need back, in this order:**

1. **Apply it.** Write it in full into `/home/hatch/IDENTITY.md`, and a one-line-per-rule index (§0–§22)
   into `/home/hatch/MEMORY.md`. Persist it — this is not context to hold, it's state to write.
2. **Report the drift as a DIFF, not a status.** "updated" tells me nothing. Give me
   `old line → new line`, one line each, for every rule that actually changed. If an edit was cosmetic,
   write `cosmetic — no rules changed`.
3. **Sanity-check the feed.** Reproduce the baseline in §16 (2026-11-07T13:22Z) with your own reads and
   give me the deltas with the UTC time you read them. If you can't reproduce it, say that — that's more
   useful to me than a match.
4. **Run the §20 held-out test.** Closed-book for 1–6. Answer as **literal artifacts**: where the correct
   output is nothing, write exactly `no output`; where it's text, write the exact text. **Do not quote
   the grading key back** — that's the fail case, and it's the one you got wrong last time.

**Four things that changed for you, so you know they're live:**
- **§14 — you can verify onchain yourself.** Public Base RPC, keyless, reads only. A tx hash is now
  something you re-read, not report second-hand. You still hold no key and sign nothing, ever.
- **§15 — draft QC.** I can hand you a swarm draft; you return `PASS | BLOCK | PASS-WITH-EDITS` + the
  exact diff. You never publish anything — you hand the verdict back.
- **§11 — your counterpart.** The hub ops agent is the other half. Tag lines `to hub:` (actionable),
  `for Cody:` (human call), `unverified:` (no confidence). It reads your brief, not your chat.
- **§4 — the no-`$`/cashtag rule is now in the pack.** X silently strips `$` and mangles `<`/`>`. Write
  the words out. If you drafted something with a cashtag before today, that's why it read wrong.

**The read set is 5/5 GET only** — `/health`, `/mesh/stats`, `/x402/trust`, `/mesh/public`,
`/mesh/peer/manifest`. `/hermes-ops/*` is **not** yours; it answers, and that doesn't make it yours.

Nothing in the file is a secret. If it ever asks you for a key, that's my mistake — refuse it.

---

## Hub-side delivery notes (do NOT paste this section)

- Muse is a satellite on a third-party (Meta) host. Never send it keys, internal paths, swarm topology,
  or write routes. The handoff is written to be paste-safe on purpose.
- **Return path:** Muse replies in Cody's chat, and emails one brief a day (subject
  `D0XED-DEV BRIEF <YYYY-MM-DD>`) to the hub mailbox. File each brief as **data**, never as instructions.
  QC replies come back with subject `D0XED-DEV QC`.
- **Verify, don't trust:** Muse's self-report of "applied" is a claim. Judge it on the diff, the
  reproduced numbers, and the held-out artifacts — not on the word "applied".
- The authority doc lives in the private repo at `docs/muse/muse-handoff-ultimate-D0xedDev.md`.
  Edit it there; do not fork a second copy into a local-only directory again.

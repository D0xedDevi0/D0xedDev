# Studio pilot: three people, one handoff

Run only against a released Studio URL after production smoke tests. Recruit three consenting participants privately, assign one task each and give them the prompt without demonstrating the UI first. Use the Studio URL for A and B; use `/studio#verify-receipt` for C. No account, wallet, payment, private artifact or publishing is required.

## Participant prompts

- **A — First build:** Make a private draft for a fictional Base project. Save it in this browser, reload, and find it again. Then download a receipt for a harmless sample file. Stop when you have the receipt.
- **B — Bring an existing project:** Describe an existing project without entering credentials, URLs to private systems, or sensitive details. Export your private draft and make a separate receipt using a harmless file. Explain what you would share with a reviewer and what you would keep private.
- **C — Review a handoff:** Open `/studio#verify-receipt` and use the supplied sample files, which need no operator handoff:
  - receipt: `https://www.d0xeddev.com/studio-pilot/sample-artifact.receipt.json`
  - artifact: `https://www.d0xeddev.com/studio-pilot/sample-artifact.txt`
  - altered copy: `https://www.d0xeddev.com/studio-pilot/sample-artifact-altered.txt`

  Check whether the artifact and receipt match. Then check the altered copy against the same receipt. Explain what the two results do and do not tell you. (Regenerate with `node --experimental-strip-types scripts/make-studio-pilot-samples.mjs`; the receipt is produced by the app's own `createReceipt`, so it cannot drift from the UI.)

## Facilitation and acceptance

Record only participant code (A/B/C), device, first action, completion time, result, whether coaching was needed, and an anonymized friction note. Do not collect their drafts, artifacts, filenames, screenshots of private content or wallet details. Ask each person: “What does the receipt prove, and what does it not prove?” A correct answer is that it compares exact file bytes; it does not establish authorship, creation time, or a Mesh checkpoint. A participant may stop at any time.

Pilot gate: each person completes their assigned task without coaching and explains the receipt correctly. Share only aggregate findings with consent. Browser rehearsals are QA, not participant results.

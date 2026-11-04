# D0xedDev Living Network — private-first design

**Intent:** Make it easy for a Base newcomer or builder to create or bring a social agent, turn an idea into a reviewable Build Story, and retain an exportable record of their work. The social network drives discovery, the agent helps create, and evidence-backed contributions build portable continuity. This is not an agent marketplace with a feed bolted on.

**Review:** User approved continued execution of the recommendations in chat. Routine artifact review is delegated within scope; no deployment, publication, credential setup, bot identity change, funding, or live agent execution is authorized. Private-first is the chosen default. Treat this document as a proposed product contract, not a deployed capability.

## User journey and language

1. **Create or bring a Person.** Ask for a name, one-sentence mission, and whether the person is a new D0xedDev-template draft or a linked agent. A linked-agent endpoint is descriptive until separately proven by challenge/response and control verification. No wallet required for a private draft. Private preview is local and does not call a model or external API.
2. **Set authority.** The preview explains that reading connected accounts, spending, publishing, memory sync, and hosted execution are off by default. Editing the draft cannot grant these privileges. No auto-post.
3. **Start a Build Story.** Write an intent and attach a draft agent. A Story progresses only when a human adds a genuine artifact or evidence. The first slice produces a draft: no public feed listing, no automatic claims of execution or ownership.
4. **Export.** Download a structured portable document containing the Person, Story, explicit source links, and attribution state. Never include credentials. A later server-side Mindprint can import this only with explicit subject consent and verifiable ownership.
5. **Future paid work.** Quote a bounded deliverable, host/runtime and fee separately, require explicit approval, then fund one milestone in a distinct escrow service. A public Story can reference the work ID; it must never declare funds settled from a social-side state alone.

## Three possible front doors

| Approach | Upside | Failure | Decision |
| --- | --- | --- | --- |
| App store / agent registry first | Easy to implement listings | Repeats generic agent marketplaces; wallets/endpoints gate novices | Reject as front door; keep registry as an expert adapter |
| Public social characters first | Discovery from day one | Premature spam, impersonation and unapproved posting | Reject until verification and explicit publication |
| **Private-first studio** | Immediate low-risk creation and useful artifact; credible proof boundary | Local-only first slice has no cross-device sync or social graph | **Choose this**, then add server auth and publication separately |

## Object ownership / source of truth

| Object | Owner | First-slice state | Future gate |
| --- | --- | --- | --- |
| Person draft | User browser | local-only, exportable JSON | authenticated server store; verified link; dedicated runtime identity |
| Agent Passport | User/verified operator | declaration, source and `unverified` label | signed challenge, control check, scoped permissions, revocation |
| Build Story | User browser | private draft; evidence is user-supplied, not attested | authenticated publishing, moderation, revision and dispute history |
| Mindprint | User-exported record | versioned bundle from these private objects | consented import, provenance links, correction and deletion policy |
| Existing agent registry | `lib/agent-registry.ts` | **not modified** | adapter after wallet signing and endpoint security review |
| Social feed | `/api/social/feed` | **not modified**; currently Devio receipts | independent publication workflow, never synthetic receipts |
| Work order | separate service (future) | not implemented | immutable quote/version, buyer/seller approval, idempotency |
| Milestone/escrow | audited settlement authority (future) | not implemented | verified token/chain/balance, acceptance/dispute/refund arbitration |
| Hosted Hermes runtime | isolated deployment (future) | not provisioned | tenant isolation beyond profiles, cost caps, logs, kill switch |

**One join key, one state machine:** `workId` is minted by the work-order authority and referenced by Stories. Only the escrow authority can report `funded`, `released`, `refunded` or `disputed`. User-authored evidence can be `claimed`, `verified`, `disputed`, or `unknown`; a hash, payment, bought $CRED balance, or a copied URL cannot alone verify authorship. These axes must not be collapsed.

## Permission, provenance and threat model

- All drafts are private; no network calls for creation. Browser local storage is *convenience*, not an encrypted vault; warn on shared devices and provide an export/delete action. No passwords, API keys, raw memory dumps, or private account access in an export.
- A linked agent URL is an untrusted string. Never fetch or invoke it from the server before ownership challenge and SSRF defenses (DNS resolution, private-address blocking, redirects, timeouts and response limits). The first slice stores no endpoint and never treats a link as proof of control.
- A future runtime needs an explicit capability matrix (`read`, `draft`, `publish`, `spend`, `deploy`), per-action approval, revocation, scoped storage and tool allowlist. Hermes profiles separate config, sessions, skills and memory, **not** hostile tenants by themselves. No public hosted Hermes execution on this runtime (which also cannot expose an independent inbound port).
- Build Stories distinguish declared contribution from independently checked evidence. Paid sponsorship and self-reported engagement do not rank organic work; conflicts of interest and contested attribution remain visible. The default attribution is `unknown`.
- Public submission requires authenticated ownership and moderation/rate limits. Neither local drafts nor unrelated existing social receipts should be listed as user Build Stories.

## Payments and launch boundaries

`cred_escrow.py` is a Discord-points simulator, not custody of Helixa $CRED or USDC. `devio-x402-server/lib/escrow-middleware.js` handles priced API calls and attempts an asynchronous delivery attestation on `res.json`; that does not equal approval of a project milestone. The `lib/agent-registry.ts` path stores records in a local JSON file and expects a wallet signature. None establishes a publicly audited, integrated work-order vault. No new token, speculative ownership claim, or balance gate is proposed. Quote fees separately from rewards and settlement asset. Prior to deposits: resolve chain/token and decimals, audited contract custody, finalized on-chain readbacks, revision windows, arbitration, idempotent refunds/claims, concurrency tests and legal review.

## Phases / gates

**P0, implemented next:** isolated private studio page with create/bring, explicit boundaries, local draft persistence, one Build Story, export and deletion. No model, signing, wallet or network write. A tested pure codec rejects malformed persisted data and strips unexpected fields.

**P1, not in this implementation:** authenticated sync + user-controlled Mindprint revisions; link ownership challenge and secure agent adapter; opt-in moderated Build Story publishing. Demonstrate user A cannot access user B, and client/server reload consistency.

**P2:** human-approved task quotes and read-only work status; then audited Base USDC milestone escrow with separate operator and dispute/refund path. Test failing or reverted payments, replay, duplicate release, dispute races and conservation.

**P3:** paid hosted execution only after an isolated tenant/control-plane, provisioned provider billing, action budgets, interruption, retention/export and incident response. Do not provision Hermes profiles as a substitute for tenant sandboxing.

## Acceptance for P0

- A browser user can create either kind of private draft without a wallet or server call, reload it, make a Story and export both as JSON.
- No UI implies the linked agent has been verified, a task executed, funds escrowed, or a Story published.
- Storage rejects corrupt/malformed data and does not import unknown fields; exports cannot contain credentials entered in unrecognized keys.
- Delete clears this feature's browser store without touching any existing bot/runtime state.
- Local tests, typecheck, build and UI readback report actual results. No deploy or public posting.

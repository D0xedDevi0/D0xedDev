# D0xedDev: truth, navigation and design refresh

## Intent and review
The user requests a current, concise, navigable, polished Base-native D0xedDev website; REA and Jev should inform decisions where justified, not become unsupported product claims. User delegated routine review and native implementation. This is an architectural change broken into testable slices. Public announcement is authorized only after the result it describes is actually verified. Deployment/push must respect platform and release boundaries.

## Baseline and alternatives
Production source baseline is origin/main at 33479779693bd222525c5cf37447afb789757b6f. Public checks found a degraded token API emitting invented values and stale public token identity. Existing commit 601469ba965069a8acd77c5156ae8b07a674c8c6 corrects these but predates newer production commits; selectively replay and validate, never replace the newer production tree.

Three approaches: retain the long page and reorder sections (low risk but little simplification); focused public entrypoint and truthful data with routes preserved (recommended); complete app rewrite (unjustified migration and security risk). This release uses the second option.

## Public experience
Homepage is a decide/learn surface: one sentence explaining the site, a small number of clear routes, the D0xed/Base visual identity and restrained motion. Short destinations lead to existing product pages; existing functionality and routes remain intact. Do not make unverifiable live, revenue, trading or market statements. Mobile, keyboard and reduced motion are first-class. Preserve access to existing product routes and operator tools through grouped navigation; demote public admin prominence, not access.

## Data and identity
Token data has nullable unknowns and unambiguous degraded state, never synthetic prices, holder addresses, supply, percentage, or other fabricated values. The Base identity uses the checked-in canonical registry, not an unchecked public deployment environment override. Market figures require validated source identity and conservative parsing; no execution or trading policy change. Accurate endpoint discovery must distinguish paid, unavailable and available endpoints, based on current observed and source behavior, not assumptions.

## Evidence and integration boundaries
REA is used to inspect actual shipped bundle and compare observed behavior with source, not to run unsafe code or claim authenticity. Jev is appropriate only for bounded, optional, redacted evidence triage; no public model calls, new provider dependencies, autonomous actions, personal-data egress, spending, trading policy or trust elevation are implied by this work. Research all seven repositories with commit/licensing boundaries; adopt principles locally, install no unreviewed hook or MCP. React Bits license requires separate inspection and permission analysis; no automatic code import.

## Verification
Test negative and partial data cases; preserve identity from registry; confirm degraded behavior under outages and real token pair identity. Execute relevant existing tests plus build and targeted route/navigation tests. Preview actual website at mobile and desktop widths, keyboard, reduced motion and key links; distinguish unauthenticated, wallet, payment, and external-service checks. Independently review the entire branch after implementation, correct findings, and rerun affected checks. Do not characterize a local-only branch as live. Verify production only following an authorized deployment and read back any X post after actual launch.

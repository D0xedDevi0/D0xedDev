---
name: Edge case discussion
about: A service behavior that the spec doesn't clearly cover — not a bug, but a gap
labels: edge-case
title: "Stage 6 'non-empty body' can't catch the headline worst case, and Stage 7 — the only stage that can — is optional"
---

## What service behavior did you encounter?

A paid endpoint can return **HTTP 200 with a non-empty body that is NOT the delivered resource** — for example:
- An error JSON: `{"error": "insufficient upstream balance", "success": false}`
- A stub: `{}` or `{"ok": true}` with no actual data
- A `text/html` "please try again" page
- A schema-valid but semantically empty response (e.g. a search that always returns `[]`)

All of these are **non-empty** and would **pass Stage 6** under the current definition.

## Which stage does this affect?

**Stage 6 (Delivery)** and **Stage 7 (Schema Validity)**.

## What does the current spec say?

> **Pass condition:** Response body is non-empty. Where `mimeType` is specified in payment terms, the response `Content-Type` header must match (or be a valid subtype).

> **Note:** Stage 7 is optional when no schema is available. Implementations should record `schema_source: null` and `passed: null` (not `false`) when no schema exists — this is not a failure, it is an absence of evidence.

## What result do you think this should produce?

The spec's own stated purpose is to catch *"the worst case: payment accepted, nothing delivered."* But that worst case is **only** reliably caught by Stage 7 — a content/schema check — and Stage 7 is **optional** and frequently `null` in practice (most x402 services don't publish a schema today). The result: a service that takes money and returns garbage can pass Stages 5–6 and produce a "fully verified" record with `overall_passed: true`.

Suggestions:
1. **Strengthen Stage 6** beyond "non-empty": require the body to be parseable as the declared `mimeType` (e.g. `application/json` → valid JSON) and non-trivial (not `{}`, not `[]`), and record a `delivery_signal` field (e.g. `parsed_json`, `non_empty`, `has_data`).
2. **Clarify Stage 7's role:** when a service does *not* publish a schema, that should lower the reliability ceiling (e.g. cap `overall_passed` at a partial state or mark the record "not content-verified"), rather than letting `null` Stage 7 silently sit inside an otherwise `overall_passed: true` record.
3. Consider a **semantic spot-check** hook: `extra.schema_url` (already listed as a Stage 7 source) should be encouraged as a required best-practice field in Stage 3 terms, so services can self-describe and Stage 7 isn't always `null`.

## Does this affect interoperability?

**Yes.** Two conforming checkers diverge on the same endpoint: one treats `{"error": ...}` as a Stage 6 pass (non-empty), another treats it as a failure. The worst-case guarantee is currently only as strong as the most lenient checker's Stage 6.

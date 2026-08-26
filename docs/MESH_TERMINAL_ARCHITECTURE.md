# PROJECT UNIFIED TERMINAL — Brainstorm + Architecture Sketch
**D0xedDev · Aug 2026 · response to @MedbdyLLC's aggregator thread**

## 1. The Thesis

The market split in 2025-26:
- **Speed-first terminals** (Axiom, Photon): power tools, hard ceiling on TAM ("people willing to set up an advanced trading terminal has a hard ceiling" — fomo cofounder)
- **Social-first apps** (fomo, ~$20M/day, $550M valuation): trading as a feed, mobile-first, but each app is its own walled garden
- **Scanners/bots** (GMGN, MCINTOSHIbot, DexScreener): signal without execution
- **Execution rails** (Bankr, 0x, Coinbase Trade API): execution without context

Nobody owns **signal → decision → execution → social proof** as ONE loop.
That's the product. Not an aggregator of *UIs* — an aggregator of the entire trade lifecycle.

> Galaxy: "What doesn't exist yet is the full unified experience that pulls it all into one place and makes each primitive feel native rather than bolted on."

## 2. Why We're Already Halfway There (D0xed unfair advantage)

| Layer | What we have | Status |
|---|---|---|
| Signal ingestion | xcli/xurl X firehose reads, VOX Space listener, mention monitor | ✅ running |
| Scanners | MCINTOSHIbot, FRESH, BONDED feeds; token risk data stack | ✅ running |
| Intelligence | ox-alpha/Hermes agent loop, NEURAL_MESH brain, memory graph | ✅ running |
| Execution | Bankr API key — swap-quote/swap with idempotency + slippage, cross-chain Base↔Solana, limit orders | ✅ keyed |
| Wallet ops | agent wallet on Base, raw tx capability | ✅ |
| Distribution | @D0xedDevi0 PremiumPlus, auto-post pipeline, YouTube/VOX | ✅ |

What's missing = the **glue**: normalized event bus, scoring engine, routing layer, one surface.

## 3. Architecture — "MESH TERMINAL"

```
┌─────────────────────────────────────────────────────────────┐
│                    L1 · INGESTION FABRIC                     │
│  xcli (X firehose)   VOX spaces listener   scanner webhooks  │
│  MCINTOSHI/FRESH/BONDED   on-chain logs (Base RPC)  GMGN     │
│        → normalizers → EVENT BUS (Redis stream / NATS)       │
└──────────────────────────┬──────────────────────────────────┘
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                L2 · SIGNAL ENGINE (the moat)                 │
│  • dedupe/correlate: same token seen across N sources        │
│  • score: social velocity × holder quality × liq depth       │
│    × dev history × narrative match                           │
│  • risk gate: honeypot check, contract scan (base-l2 stack)  │
│  • LLM pass: ox-alpha classifies narrative, flags rugspeak   │
│  output: ranked TOKEN_SIGNAL events w/ confidence            │
└──────────────────────────┬──────────────────────────────────┘
                           ▼
┌─────────────────────────────────────────────────────────────┐
│              L3 · ROUTING & EXECUTION LAYER                  │
│  policy engine (per-user/per-agent rules):                   │
│    IF score > X AND risk=clean AND size ≤ cap                │
│    THEN route → best venue                                   │
│  venues: Bankr swap API (default), 0x, Coinbase Trade API,   │
│  Aerodrome/Uniswap direct raw-tx fallback                    │
│  smart routing: quote all, pick best net-out after fees      │
│  guards: idempotency keys, slippage bps, position caps,      │
│  kill switch, dry-run mode                                   │
└──────────────────────────┬──────────────────────────────────┘
                           ▼
┌─────────────────────────────────────────────────────────────┐
│           L4 · SURFACE (one terminal, many skins)            │
│  🖥 web terminal (blueprint UI: navy #001240 / cyan #00d4ff) │
│  📱 Telegram bot (first skin — we already live here)         │
│  🤖 X replies (Bankr-style: "buy $X from the feed")          │
│  every surface = feed + chart + one-tap exec + PnL card      │
└──────────────────────────┬──────────────────────────────────┘
                           ▼
┌─────────────────────────────────────────────────────────────┐
│           L5 · SOCIAL PROOF LOOP (what fomo lacks)           │
│  trades auto-publish as cards → followers copy w/ one tap    │
│  → their fills re-enter the bus as signals                   │
│  agent-trader identities (Helixa-style) build track record   │
└─────────────────────────────────────────────────────────────┘
```

## 4. Key Design Decisions
1. **Event bus over scraping UIs.** We don't embed fomo/pumpfun — we ingest the same underlying signals they show (launches, wallet moves, social velocity) and render natively.
2. **Bankr first as executor.** Keyed, idempotent, slippage-protected, cross-chain. Direct DEX raw-tx as fallback path for speed.
3. **Telegram as v1 surface.** Zero frontend work, we already operate there, fastest to dogfood with real size.
4. **Signal engine is the moat**, not aggregation. Anyone can iframe charts. Correlating X narrative + scanner hits + on-chain state into one confidence score is defensible and it's what our stack uniquely does.
5. **Dry-run everything first.** Policy engine starts in shadow mode: it "would have traded" and logs paper PnL before a dollar moves.

## 5. Build Plan
- **Phase 0 (days):** Event bus skeleton (Redis stream), adapters for xcli mentions + scanner outputs → normalized `TokenSignal` schema.
- **Phase 1 (week 1-2):** Scoring engine v0 (heuristic weights), Telegram terminal skin (/signal /buy /pos commands), Bankr exec wired behind dry-run flag.
- **Phase 2:** Shadow-mode paper trading ≥2 weeks, publish scorecard publicly (transparency = marketing).
- **Phase 3:** Live micro-size execution, smart quote-routing across venues, web terminal blueprint UI.
- **Phase 4:** Social loop — trade cards auto-posted, follower copy-trade, agent track records on-chain.

## 6. Monetization (later, but sketch now)
- Copy-trade fee share on the social loop
- Pro tier: higher caps, faster signals, multi-wallet
- The terminal itself stays free — distribution IS the product (fomo playbook)

## 7. Risks
- **Regulatory drift** around copy-trading → frame as "signals + self-custody exec", no custody ever.
- **Venue dependency** (Bankr) → abstraction interface so any router plugs in.
- **Signal quality decay** → shadow-mode metrics gate every model change.

NFA/DYOR. Internal doc.

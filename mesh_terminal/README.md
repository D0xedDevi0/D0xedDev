🟦 MESH TERMINAL — Phase 0

Signal → Route → Execute → Prove. One loop.

Quickstart:
  python3 -m mesh_terminal.demo          # end-to-end shadow run, zero deps
  python3 -m mesh_terminal.cli signal top
  python3 -m mesh_terminal.cli tail      # live bus tail

Layout:
  bus.py       EventBus — pub/sub + SQLite-persisted log (stdlib only)
  schema.py    TokenSignal + BusEvent dataclasses
  adapters/    dexscreener.py, xcli_mentions.py  (each = poll → normalize)
  engine.py    SignalEngine — dedupe/correlate/score/risk-gate
  policy.py    PolicyEngine — dry-run shadow fills, kill switch
  cli.py       operator surface
  demo.py      wires everything with synthetic + live feeds

Conventions:
  🟦 square bullet marker. Pure stdlib core (pip-free). Dry-run default.
  Paper mode is UNMISSABLE in any UI/output touching execution.

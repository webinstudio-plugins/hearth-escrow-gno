# HearthEscrow Companion Web App

Zero-dependency static ES-module web dashboard for **HearthEscrow** (`gno.land/r/webinstudio/hearthescrow`).

## Features
- **Interactive Sandbox Mode:** Full deterministic BigInt mirror of the on-chain Gno realm (`engine.js`) with Patron, Builder, Co-Sponsor, and Independent Arbiter persona switching, block height fast-forwarding (for testing `ClaimTimeoutPayout` & `ReclaimExpiredQuest`), live solvency verification, and GnoWeb Markdown preview.
- **Live Onyx Testnet (`onyx-1`) Mode:** Direct browser CORS JSON-RPC queries (`status`, `vm/qeval`, `vm/qrender`) to `https://rpc.onyx.testnets.gno.land:443`, Adena Wallet signing (`window.adena`), and exact copy-paste `gnokey maketx call` command generation.

## Run & Test
```bash
# Run automated parity, DOM integrity, and live Onyx RPC tests (Node.js >= 20)
node test_web.mjs

# Serve locally (any static HTTP server works — zero build step)
python -m http.server 8080
```

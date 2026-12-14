# HearthEscrow — Gno.land Milestone Escrow Vault & Guild Reputation Ledger

> **Gnome Tavern Hackathon Entry (Gno.land Onyx Testnet `onyx-1`)**  
> Built by **WebinStudio** · Pure Gno `v1.8.1` (Interrealm v2) · Zero Happy-Path Protocol Fees

**HearthEscrow** is a trustless multi-milestone native `ugnot` escrow vault, independent dispute arbitration system, and soulbound builder reputation ledger built natively for **Gno.land**.

DAOs, hackathon organizers, and open-source maintainers can lock `ugnot` across 1–8 verifiable milestones, invite community co-sponsors to top up bounties, release payouts atomically upon commit/IPFS deliverable proofs, protect builders against unresponsive patrons via timeout claims, protect sponsors against stalled projects via pro-rata refunds, and mint composable on-chain Guild XP & verifiable milestone receipts queryable by any other Gno realm.

---

## Architecture (Composable 2-Package Design)

```text
┌──────────────────────────────────────────────────────────────────────────┐
│  Surface 1: Native GnoWeb Markdown + On-Chain SVG UI (Render(path))      │
│  /  |  /quest/{id}  |  /builder/{addr}  |  /leaderboard  |  /stats       │
├──────────────────────────────────────────────────────────────────────────┤
│  Surface 2: Companion Web Dashboard (web/)                               │
│  Live Onyx RPC (vm/qeval + vm/qrender) + Adena Wallet + Sandbox Mirror   │
└───────────────────────────────┬──────────────────────────────────────────┘
                                │
                                ▼
┌──────────────────────────────────────────────────────────────────────────┐
│  Stateful Realm: gno.land/r/webinstudio/hearthescrow                     │
│  • Native ugnot custody via chain/banker (BankerTypeRealmSend)           │
│  • Deterministic AVL storage (p/nt/avl/v0 + p/nt/seqid/v0; zero Go maps) │
│  • Multi-milestone escrow + Crowdfunded TopUp + Pro-Rata Refunds         │
│  • Anti-ghosting ClaimTimeoutPayout + Anti-abandonment ReclaimExpired    │
│  • Independent Arbiter Quorum (hard-capped <= 500 bps fee, 3-way split)  │
│  • Soulbound Guild XP & Cross-Realm API (GetBuilderStats, VerifyProof)   │
└───────────────────────────────┬──────────────────────────────────────────┘
                                │ imports
                                ▼
┌──────────────────────────────────────────────────────────────────────────┐
│  Reusable Pure Package: gno.land/p/webinstudio/escrowkit                 │
│  • Overflow-safe MulDivBps, SplitByBps, AllocateProportional, SplitDispute│
│  • Exact 1-ugnot dust conservation (zero rounding leakage)               │
│  • Evidence URL allowlist (https:// & ipfs:// only) + XML/MD sanitizers  │
│  • Pure on-chain SVG chart/timeline/crest/solvency generators (p/nt/svg) │
│  • GnoWeb ?help&__func=... interactive transaction link builder          │
└──────────────────────────────────────────────────────────────────────────┘
```

### Verified Onyx Genesis Stdlib Dependencies Only
Every import is verified live on `onyx-1` (`https://rpc.onyx.testnets.gno.land:443`) with zero unaudited external dependencies:
- `chain`, `chain/banker`, `chain/runtime`, `chain/runtime/unsafe`
- `gno.land/p/nt/avl/v0`, `gno.land/p/nt/seqid/v0`, `gno.land/p/nt/mux/v0`, `gno.land/p/nt/ufmt/v0`
- `gno.land/p/nt/mdalert/v0`, `gno.land/p/nt/svg/v0`, `gno.land/p/nt/markdown/sanitize/v0`

---

## Core Security Guarantees (Gno Interrealm v2 / `v1.8.1`)

1. **Live Realm Capability Guard (`cur.IsCurrent()`):** Every mutating crossing entrypoint validates `cur.IsCurrent()` before inspecting caller identity or touching funds.
2. **Confused-Deputy Deposit Guard (`cur.Previous().IsUserCall()`):** Coin-accepting entrypoints (`CreateQuest`, `TopUpQuest`) reject intermediate code realms and ephemeral `maketx run` frames before reading `unsafe.OriginSend()`, and strictly require single-denom `ugnot >= 1000` so foreign coins can never be trapped.
3. **Checks-Effects-Interactions (CEI):** Every milestone transition, escrow ledger decrement, and reputation update finalizes *before* `BankerTypeRealmSend.SendCoins`.
4. **Exact Conservation Math:** Integer BPS splitting, proportional top-ups, 3-way dispute splits (`builder + sponsorRefund + arbiterFee == escrow`), and pro-rata multi-sponsor refunds preserve every single `1 ugnot` with zero `int64` overflow.
5. **Live On-Chain Solvency Proof (`Render("stats")` & `VerifySolvency()`):** Compares live `banker.NewReadonlyBanker().GetCoin(VaultAddress(), "ugnot")` against `totalEscrowedUgnot` and renders a live on-chain SVG Solvency Seal directly in GnoWeb.
6. **Sanitized Output & Strict URL Policy:** All dynamic prose/table cells pass `p/nt/markdown/sanitize/v0` and XML escaping; deliverable evidence links allow strictly `https://` and `ipfs://` (blocking `javascript:`, `data:`, and Markdown link-breakout characters).

---

## Key Features & GnoWeb Routes

| GnoWeb Route | Description |
|---|---|
| `/r/webinstudio/hearthescrow` | **Tavern Hall**: On-chain SVG Capital Ledger chart, status/category filters, paginated Quest table, 1-click `+ Create Quest` txlink |
| `/r/webinstudio/hearthescrow:quest/{id}` | **Quest Detail Ledger**: On-chain SVG Milestone Timeline, deliverable proof & commit hashes, co-sponsor table, applicants, dispute notices, 1-click txlinks |
| `/r/webinstudio/hearthescrow:builder/{addr}` | **Builder Guild Passport**: On-chain SVG Guild Crest card (`Apprentice` → `Tavern Legend`), verified XP, dispute ratio, commit receipt history |
| `/r/webinstudio/hearthescrow:leaderboard` | **Guild Hall of Fame**: Deterministic ranking by verified XP, total `ugnot` earned, and address tie-break |
| `/r/webinstudio/hearthescrow:arbiter/{addr}` | **Arbiter Docket**: Active disputes awaiting ruling plus immutable historical rulings |
| `/r/webinstudio/hearthescrow:stats` | **Live Solvency & Security Audit**: On-chain SVG Solvency Seal + full vault conservation table |

### Cross-Realm Composable Read API (For DAOs, Grants & Indexers)
- `TotalValueLocked() int64`
- `VerifySolvency() (vaultUgnot int64, accountedEscrow int64, solvent bool)`
- `GetBuilderStats(addr address) (xp int64, rank string, milestones int, questsDone int, earnedUgnot int64)`
- `VerifyMilestoneProof(questID uint64, milestoneIdx int) (verified bool, builder address, proofURL string, commitHash string, paidUgnot int64)`
- `GetProtocolSummaryJSON() string`, `GetQuestsJSON(offset, limit int) string`, `GetQuestJSON(questID uint64) string`, `GetLeaderboardJSON(limit int) string`

---

## Verification & Test Receipts

### 1. Gno VM Test Suite (`gno test -v` + `gno lint`, Gno `v1.8.1`)
- **`gno.land/p/webinstudio/escrowkit` — 7/7 PASS (`0` lint warnings):**
  - `TestSplitByBpsConservation` (prime odd `10,000,007 ugnot` exact conservation)
  - `TestMulDivBpsOverflowSafe` (`1e15 ugnot` overflow immunity)
  - `TestAllocateProportionalConservation`
  - `TestSplitDisputeConservation` (3-way conservation + `500 bps` cap enforcement)
  - `TestValidateEvidenceURLSecurity` (`javascript:`, `data:`, breakout rejection)
  - `TestSVGRenderersSafeAndWellFormed` (XML escaping + valid base64 SVG)
  - `TestFormatGNOT` (exact integer formatting without `%06d` padding bugs)
- **`gno.land/r/webinstudio/hearthescrow` — 10/10 PASS (`0` lint warnings):**
  - `TestFullHappyPathMultiMilestoneAndReputation`
  - `TestCrowdfundedTopUpAndProRataCancelRefund`
  - `TestAntiGhostingTimeoutPayout`
  - `TestDisputeFreezesTimeoutAndThreeWaySplitConservesFunds`
  - `TestReclaimExpiredProtectsSubmittedMilestones`
  - `TestAdversarialSecurityGuards` (non-EOA MITM rejection, foreign denom rejection, dust spam guard, self-arbitration guard, XSS URL guard, unauthorized caller guards)
  - `TestRenderRoutesAndJSONReadAPIs`
  - `TestCoSponsorProRataDisputeRefundAndRepeatTopUp` (5-party exact conservation on `4,000,003 ugnot`)
  - `TestDoubleSettlementAndReplayPrevention`
  - `TestLeaderboardOrderingAndQueryFilters`

### 2. Companion Web App Verification (`node web/test_web.mjs`)
- **8/8 PASS** — BigInt conservation parity with `escrowkit`, full sandbox lifecycle, DOM binding integrity, `gnokey` command generation, and live `onyx-1` RPC + ABCI `vm/qfile` connectivity.

---

## Quickstart

### Run Gno Tests Locally
```bash
cd gno
gno test -v ./gno.land/p/webinstudio/escrowkit ./gno.land/r/webinstudio/hearthescrow
gno lint ./gno.land/p/webinstudio/escrowkit ./gno.land/r/webinstudio/hearthescrow
```

### Run Companion Web Dashboard Locally
```bash
# Run automated verification suite (Node.js >= 20)
node web/test_web.mjs

# Serve static dashboard locally (zero build step)
npx serve web
# or: python -m http.server 8080 --directory web
```
Open `http://localhost:8080` to use **Interactive Sandbox** (instant full-lifecycle demo across Patron, Builder, Co-Sponsor, and Arbiter roles) or switch to **Live Onyx Testnet (`onyx-1`)** to query deployed realms via direct browser CORS JSON-RPC and sign via Adena Wallet or generated `gnokey` CLI commands.

See [DEPLOY_AND_SUBMIT.md](./DEPLOY_AND_SUBMIT.md) for 1-minute Onyx Testnet deployment commands.

---

## Post-Hackathon Retention Roadmap (3-Month & 6-Month Mainnet Plan)
- **Month 1–3 (Onyx → Mainnet Launch):** Publish `p/webinstudio/escrowkit` & `r/webinstudio/hearthescrow` on Gno.land Mainnet; add GRC-20 multi-token escrow pools alongside native `ugnot` using `p/nt/grc20/v0`; integrate with `r/sys/users` handle resolution so Guild Passports display `@handle` natively.
- **Month 4–6 (DAO & Ecosystem Integrations):** Add `p/nt/commondao` arbiter committee support (multi-sig DAO panels as arbiters instead of single address), webhook/RSS indexer for open Gno bounties, and reputation-gated grant integrations with ecosystem DAOs.

---

*Authored by **WebinStudio** · MIT Licensed.*

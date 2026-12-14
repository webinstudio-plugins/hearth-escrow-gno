# HearthEscrow — 1-Minute Onyx Testnet Deployment & DoraHacks Submission Packet

> **Deadline:** `2026-12-18 01:00 UTC` (`2026-12-18 10:00 KST`)  
> **Target Network:** Gno.land **Onyx Testnet** (`chainid: onyx-1`, RPC: `https://rpc.onyx.testnets.gno.land:443`)  
> **GnoWeb Explorer:** `https://onyx.testnets.gno.land`  
> **Author / Entity:** **WebinStudio**

---

## Part 1 — Exact Onyx Testnet (`onyx-1`) Deployment Steps

### Step 1: Create or Select Your `gnokey` Wallet
```bash
gnokey add webinstudio
# Inspect your g1... address:
gnokey list
```

### Step 2: Drip Testnet `ugnot` from the Onyx Faucet
1. Open the official Gno.land Faucet Hub: **https://faucet.gno.land**
2. Select **Onyx Testnet (`onyx-1`)**, paste your `g1...` address, and request `GNOT` (drip at least `30 GNOT` so you can deploy both packages and seed 2–3 live demo quests!).
3. Verify your balance on Onyx:
```bash
gnokey query auth/accounts/<YOUR_G1_ADDRESS> -remote "https://rpc.onyx.testnets.gno.land:443"
```

### Step 3: Choose Your Namespace (Fastest: Zero-Registration `g1...` Address Namespace!)
On Onyx (`onyx-1`), every wallet automatically owns its own address namespace (`gno.land/p/<YOUR_G1_ADDRESS>/...` and `gno.land/r/<YOUR_G1_ADDRESS>/...`) with **zero username registration required**.

- **Option A (Fastest — 10 seconds, no name registration needed):** Retarget `webinstudio` to your `g1...` address using our included script:
  ```powershell
  .\scripts\retarget_namespace.ps1 -Namespace "<YOUR_G1_ADDRESS>"
  ```
- **Option B (Named Namespace):** If you already own the registered `webinstudio` username on `onyx-1`, skip the script and keep `webinstudio` as-is!

### Step 4: Publish Pure Package `escrowkit` FIRST, Then Realm `hearthescrow`
Replace `<NS>` below with either `<YOUR_G1_ADDRESS>` (Option A) or `webinstudio` (Option B):

```bash
# 1. Deploy pure package p/<NS>/escrowkit
gnokey maketx addpkg \
  -pkgpath "gno.land/p/<NS>/escrowkit" \
  -pkgdir "./gno/gno.land/p/webinstudio/escrowkit" \
  -gas-fee "1000000ugnot" \
  -gas-wanted "10000000" \
  -broadcast \
  -chainid "onyx-1" \
  -remote "https://rpc.onyx.testnets.gno.land:443" \
  webinstudio

# 2. Deploy stateful realm r/<NS>/hearthescrow
gnokey maketx addpkg \
  -pkgpath "gno.land/r/<NS>/hearthescrow" \
  -pkgdir "./gno/gno.land/r/webinstudio/hearthescrow" \
  -gas-fee "1000000ugnot" \
  -gas-wanted "15000000" \
  -broadcast \
  -chainid "onyx-1" \
  -remote "https://rpc.onyx.testnets.gno.land:443" \
  webinstudio
```

### Step 5: Seed 2 Live Quests on Onyx so Judges Immediately See Live TVL, SVG Charts & Solvency Seal!
Create a second local test key (`gnokey add arbiter_demo`) to act as independent arbiter (remember: HearthEscrow enforces `arbiter != patron`!):

```bash
# Seed Quest #1 (Open 3-milestone quest with 5 GNOT escrowed)
gnokey maketx call \
  -pkgpath "gno.land/r/<NS>/hearthescrow" \
  -func "CreateQuest" \
  -args "Build GnoWeb Markdown Diff Viewer" \
  -args "Deterministic pure Gno package + realm comparing two Render() revisions." \
  -args "tooling" \
  -args "<ARBITER_G1_ADDRESS>" \
  -args "" \
  -args "Diff Engine Pure Pkg,Interactive GnoWeb Realm,Tests & Docs" \
  -args "3000,4500,2500" \
  -args "250" \
  -args "100" \
  -args "50000" \
  -send "5000000ugnot" \
  -gas-fee "1000000ugnot" \
  -gas-wanted "5000000" \
  -broadcast \
  -chainid "onyx-1" \
  -remote "https://rpc.onyx.testnets.gno.land:443" \
  webinstudio
```

### Step 6: Verify Live Deployment in GnoWeb & Companion Web App
1. Open your live GnoWeb realm:
   - `https://onyx.testnets.gno.land/r/<NS>/hearthescrow`
   - `https://onyx.testnets.gno.land/r/<NS>/hearthescrow:quest/1`
   - `https://onyx.testnets.gno.land/r/<NS>/hearthescrow:stats` (verify live green **SOLVENCY INVARIANT VERIFIED: 100% BACKED** SVG seal!)
2. Deploy `web/` to GitHub Pages (zero build step: just enable Pages from `/web` or copy `web/` to `docs/`!) and confirm switching to **Live Onyx Testnet (`onyx-1`)** loads your live Quest #1 via CORS JSON-RPC!

---

## Part 2 — 2-Minute Demo Video Recording Script (20% Judging Weight)

Record a crisp **120-second screen walkthrough** (1080p, voiceover or clear captions):
1. **0:00–0:20 (Hook & Problem):** Show `https://onyx.testnets.gno.land/r/<NS>/hearthescrow` live on Onyx! Explain the milestone escrow gap in Web3/DAO grants and highlight the **pure on-chain SVG Capital Ledger chart** rendered directly in GnoWeb.
2. **0:20–0:45 (On-Chain GnoWeb UX & Solvency Proof):** Click into `:quest/1` (show the **SVG Milestone Timeline** + 1-click `?help&__func=...` txlinks), then click `:stats` to show the live **SVG Solvency Invariant Seal** (`Vault Balance >= Accounted Escrow`).
3. **0:45–1:25 (Companion Dashboard Interactive Lifecycle):** Open the companion web app (`web/`):
   - Show live Onyx Testnet sync (`onyx-1` block height + live `vm/qrender`).
   - Switch to **Interactive Sandbox**: approve a milestone as Patron (watch builder balance & Guild XP update live!), fast-forward `+500 Blocks` to demonstrate **Anti-Ghosting Timeout Payout**, switch to Arbiter and resolve the disputed milestone with the BPS split slider (showing exact 3-way conservation!).
4. **1:25–1:50 (Code & Security Depth):** Show terminal output of `gno test -v` (**17/17 PASS**, `gno lint` **0 issues**) highlighting `cur.IsCurrent()`, `cur.Previous().IsUserCall()`, CEI payout ordering, and pro-rata multi-sponsor refunds.
5. **1:50–2:00 (Closing & Retention):** Highlight reusable `p/<NS>/escrowkit`, Cross-Realm `GetBuilderStats`/`VerifyMilestoneProof` API, and 3-month/6-month Mainnet roadmap.

---

## Part 3 — DoraHacks Submission Form Copy-Paste Packet

### Project Name
`HearthEscrow — Multi-Milestone Escrow Vault & Guild Reputation Ledger`

### Tagline (One-Liner, <= 120 chars)
`Trustless multi-milestone ugnot escrow, pro-rata crowdfunded bounties, arbiter splits, and soulbound Guild XP on Gno.land.`

### Category / Tags
`DeFi`, `DAO & Governance`, `Developer Tooling`, `Gno.land`, `Onyx Testnet`

### Live Deployment Links (Fill `<NS>` & GitHub URL after pushing!)
- **Live GnoWeb Realm (Onyx Testnet):** `https://onyx.testnets.gno.land/r/<NS>/hearthescrow`
- **Live Solvency Audit Route:** `https://onyx.testnets.gno.land/r/<NS>/hearthescrow:stats`
- **Live Pure Package (`escrowkit`):** `https://onyx.testnets.gno.land/p/<NS>/escrowkit`
- **Companion Web Dashboard:** `https://<YOUR_GITHUB_USER>.github.io/<REPO_NAME>/`
- **Public GitHub Repository:** `https://github.com/<YOUR_GITHUB_USER>/<REPO_NAME>`
- **Demo Video URL:** `<YOUTUBE_OR_LOOM_URL>`

### Detailed Project Description (Copy-Paste into DoraHacks BUIDL Description)
```markdown
## What is HearthEscrow?
**HearthEscrow** is a Gno-native multi-milestone native `ugnot` escrow vault, independent dispute arbitration engine, and soulbound builder reputation ledger built by **WebinStudio** for the **Gnome Tavern Hackathon** on **Onyx Testnet (`onyx-1`)**.

## The Problem
DAO grants, hackathon prizes, and open-source bounties face a two-sided trust gap:
- **Patrons & co-sponsors** risk paying upfront without verifiable milestone delivery or losing crowdfunded funds unfairly when a bounty is cancelled/abandoned.
- **Builders** risk shipping audited code and being ghosted during review, while having no portable on-chain proof of their shipped deliverables.

## How HearthEscrow Solves It (100% Gno Interrealm v2 Native)
HearthEscrow ships as **two composable Gno packages** using strictly verified Onyx genesis stdlibs (`p/nt/avl/v0`, `p/nt/seqid/v0`, `p/nt/mux/v0`, `p/nt/svg/v0`, `p/nt/mdalert/v0`, `p/nt/markdown/sanitize/v0`):

1. **Reusable Pure Package (`p/webinstudio/escrowkit`)**:
   - Overflow-safe integer BPS accounting (`MulDivBps`, `SplitByBps`, `AllocateProportional`, `SplitDispute`) with **exact 1-`ugnot` conservation** (zero dust leakage).
   - Pure on-chain SVG visualizers (`RenderTVLBreakdownSVG`, `RenderMilestoneTimelineSVG`, `RenderGuildCrestSVG`, `RenderSolvencyBadgeSVG`) embedded cleanly inside GnoWeb Markdown.
   - Strict evidence URL allowlist (`https://` and `ipfs://` only), Markdown/XML sanitizers, and GnoWeb `?help&__func=...` transaction link builders.
2. **Stateful Escrow & Guild Realm (`r/webinstudio/hearthescrow`)**:
   - **Multi-Milestone Escrow (`1–8` milestones, `0%` happy-path fee)** using `chain/banker` (`BankerTypeRealmSend`).
   - **Crowdfunded Top-Ups + Pro-Rata Co-Sponsor Refunds:** Anyone can top up an active quest; cancellations, expired reclaims, and dispute refunds return `ugnot` pro-rata to every contributor.
   - **Dual-Sided Liveness:** Builders can invoke `ClaimTimeoutPayout` if ghosted past `ReviewWindowBlocks`; sponsors can invoke `ReclaimExpiredQuest` after `DeadlineHeight` without confiscating already-submitted milestones.
   - **Independent Dispute Arbitration:** Disputes freeze timeout auto-release until the designated arbiter (`arbiter != patron`) executes an immutable 3-way split (hard-capped `<= 500 bps` arbiter fee).
   - **Soulbound Guild Reputation & Cross-Realm API:** Approved milestones mint Guild XP (`Apprentice` → `Tavern Legend`) and immutable commit receipts queryable on-chain by any DAO via `GetBuilderStats(addr)` and `VerifyMilestoneProof(questID, idx)`.
   - **Live On-Chain Solvency Audit (`:stats`):** Continuously verifies `banker.GetCoin(vault, "ugnot") >= totalEscrowedUgnot`.
3. **Dual UX (Native GnoWeb + Companion Web Dashboard):**
   - Full multi-route GnoWeb app with on-chain SVGs and 1-click txlinks.
   - Zero-bloat companion web app connecting directly to Onyx JSON-RPC (`vm/qeval` & `vm/qrender`), supporting Adena Wallet + `gnokey` CLI command generation, plus a full Interactive Sandbox mode.

## Security & Testing Verification
- **17/17 passing Gno VM tests** (`gno test -v`, Gno `v1.8.1`), including adversarial security tests (`cur.IsCurrent()`, `cur.Previous().IsUserCall()` confused-deputy guard, foreign denom rejection, dust guard, replay/double-settlement prevention, 5-party exact conservation, XSS/Markdown sanitization).
- **0 warnings** on `gno lint` and **8/8 passing** automated companion web + live Onyx RPC tests.

## 3-Month & 6-Month Mainnet Retention Roadmap
- **Months 1–3:** Mainnet launch of `escrowkit` & `hearthescrow`, GRC-20 multi-token escrow vaults via `p/nt/grc20/v0`, and `r/sys/users` handle integration.
- **Months 4–6:** Multi-sig DAO arbiter panels via `p/nt/commondao`, cross-realm reputation gating for Gno DAOs, and open bounty notification indexers.
```

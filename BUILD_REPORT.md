# HearthEscrow — Verification & Build Report

- **Timestamp:** `2026-12-14` (D-4 before `2026-12-18 01:00 UTC` / `2026-12-18 10:00 KST` deadline)
- **Project:** **HearthEscrow** (`gno.land/p/webinstudio/escrowkit` + `gno.land/r/webinstudio/hearthescrow`)
- **Author / Tax Entity:** **WebinStudio** (`웹인스튜디오`)
- **Workspace Folder:** `C:\Users\user\Desktop\work\수익실행_202612\gnome-tavern-gno-40k`
- **External Network / Push Status:** Zero public GitHub pushes and zero live DoraHacks submissions executed (ready for owner review & 1-minute deployment).

---

## 1. Hackathon Rules & Onyx Testnet Verification

Verified live against DoraHacks documentation and `https://rpc.onyx.testnets.gno.land:443`:
- **Event:** DoraHacks **Gnome Tavern Hackathon (Gno.land)** (`Nov 23 – Dec 18, 2026 01:00 UTC`).
- **Prize Pool:** Up to **$40,000 USD eq. in GNOT** ($10,000 immediate across 16 winners + up to $30,000 3-month / 6-month builder retention awards).
- **Judging Rubric:** Technical Completeness **40%** · User Appeal / UX **20%** · Creativity & Originality **20%** · Documentation & Demonstration **20%**.
- **Required Deliverables:** Live working deployment on **Gno.land Onyx Testnet (`onyx-1`)**, public GitHub repository, clear README, and demo video walkthrough.
- **Live Onyx Testnet Telemetry Verified:**
  - `network`: **`onyx-1`**
  - `rpc`: **`https://rpc.onyx.testnets.gno.land:443`** (`Access-Control-Allow-Origin: *`, `POST` CORS confirmed live!)
  - `gnoweb`: **`https://onyx.testnets.gno.land/`** (HTTP `200` confirmed live!)
  - Live block height checked: **`#1,850,720+`**
  - Verified genesis packages on-chain (`vm/qfile` = `True`): `p/nt/avl/v0`, `p/nt/ufmt/v0`, `p/nt/mux/v0`, `p/nt/seqid/v0`, `p/nt/mdalert/v0`, `p/nt/svg/v0`, `p/nt/markdown/sanitize/v0`, `p/nt/testutils/v0`, `r/sys/users`.

---

## 2. Real Gno `v1.8.1` Toolchain Verification Receipts

Compiled official `gnolang/gno` tag `v1.8.1` (`gno.exe` & `gnokey.exe`, CPU-only, `GOMAXPROCS=2`) in isolated scratch tooling and ran full `gno fmt`, `gno lint`, and `gno test -v` against both packages:

### Pure Package: `gno.land/p/webinstudio/escrowkit` (`7/7 PASS`, `gno lint` = `0`)
| Test | Status | Gno VM Gas |
|---|---|---:|
| `TestSplitByBpsConservation` | PASS | `896,153` |
| `TestMulDivBpsOverflowSafe` | PASS | `357,440` |
| `TestAllocateProportionalConservation` | PASS | `399,706` |
| `TestSplitDisputeConservation` | PASS | `448,652` |
| `TestValidateEvidenceURLSecurity` | PASS | `2,990,906` |
| `TestSVGRenderersSafeAndWellFormed` | PASS | `79,134,261` |
| `TestFormatGNOT` | PASS | `1,225,606` |

### Stateful Realm: `gno.land/r/webinstudio/hearthescrow` (`10/10 PASS`, `gno lint` = `0`)
| Test | Status | Gno VM Gas |
|---|---|---:|
| `TestFullHappyPathMultiMilestoneAndReputation` | PASS | `18,109,505` |
| `TestCrowdfundedTopUpAndProRataCancelRefund` | PASS | `8,562,145` |
| `TestAntiGhostingTimeoutPayout` | PASS | `9,925,688` |
| `TestDisputeFreezesTimeoutAndThreeWaySplitConservesFunds` | PASS | `12,403,658` |
| `TestReclaimExpiredProtectsSubmittedMilestones` | PASS | `9,156,078` |
| `TestAdversarialSecurityGuards` | PASS | `11,888,729` |
| `TestRenderRoutesAndJSONReadAPIs` | PASS | `173,083,140` |
| `TestCoSponsorProRataDisputeRefundAndRepeatTopUp` | PASS | `16,586,741` |
| `TestDoubleSettlementAndReplayPrevention` | PASS | `11,129,584` |
| `TestLeaderboardOrderingAndQueryFilters` | PASS | `83,261,704` |

### Real Gno `v1.8.1` Bugs Caught & Eliminated by Compiling Locally
1. **`p/nt/avl/v0` single-return `Get(key) any`:** Caught breaking change from legacy `(any, bool)` signature and updated all AVL lookups to `v, ok := tree.Get(k).(*T)`.
2. **`p/nt/ufmt/v0` zero-padding:** Caught that reflection-free `ufmt.Sprintf("%06d", n)` omits leading zeros; replaced with deterministic explicit zero-padding in `FormatGNOT`.
3. **Gno stdlib `sort`:** Replaced reflection-dependent `sort.Slice` with deterministic `sort.Sort(builderByRank)`.
4. **GnoVM method-on-conversion guard:** Wrapped `seqid.ID(id)` via local binding `questKey(id)` to avoid GnoVM preprocessor nil-deref.

---

## 3. Companion Web App Verification Receipt (`node web/test_web.mjs`)

- `node --check web/engine.js web/app.js` → `EXIT=0` (zero syntax errors)
- `node web/test_web.mjs` → **`8/8 PASS` (`EXIT=0`)**:
  1. BigInt BPS split exact 1-`ugnot` conservation parity with `escrowkit`
  2. Three-way dispute split conservation + `500 bps` cap enforcement
  3. `formatGNOT` exact integer formatting parity
  4. Evidence URL security validation (`javascript:` / `data:` / Markdown breakout rejection)
  5. Full Sandbox lifecycle + pro-rata cancel refund + arbiter dispute split + anti-ghosting timeout + solvency invariant
  6. `gnokey maketx call` CLI generator targeting `onyx-1`
  7. Static HTML/JS DOM ID integrity check (zero broken references)
  8. Live Onyx Testnet (`onyx-1`) `/status` + `abci_query` (`vm/qfile` `gno.land/p/nt/avl/v0`) connectivity check

---

## 4. Complete Package File Inventory

```text
gnome-tavern-gno-40k/
├── README.md
├── BUILD_REPORT.md
├── DEPLOY_AND_SUBMIT.md
├── LICENSE
├── scripts/
│   └── retarget_namespace.ps1
├── gno/
│   ├── gnowork.toml
│   └── gno.land/
│       ├── p/webinstudio/escrowkit/
│       │   ├── gnomod.toml
│       │   ├── math.gno
│       │   ├── sanitize.gno
│       │   ├── txlink.gno
│       │   ├── svgcharts.gno
│       │   └── escrowkit_test.gno
│       └── r/webinstudio/hearthescrow/
│           ├── gnomod.toml
│           ├── types.gno
│           ├── vault.gno
│           ├── quests.gno
│           ├── milestones.gno
│           ├── reputation.gno
│           ├── render.gno
│           └── hearthescrow_test.gno
└── web/
    ├── index.html
    ├── styles.css
    ├── engine.js
    ├── app.js
    ├── test_web.mjs
    └── README.md
```

---

## 5. Remaining Owner Actions Before `2026-12-18 10:00 KST`

1. **Fund Onyx Testnet Wallet (~2 min):** Create/select a `gnokey` wallet and drip `~30 GNOT` at `https://faucet.gno.land` (`onyx-1`).
2. **Deploy Both Gno Packages (~1 min):** Optionally run `.\scripts\retarget_namespace.ps1 -Namespace "<YOUR_G1_ADDRESS>"` (for instant zero-registration address namespace), then run the two `gnokey maketx addpkg` commands + 1 `CreateQuest` seed command in [DEPLOY_AND_SUBMIT.md](./DEPLOY_AND_SUBMIT.md).
3. **Push Public GitHub Repo + Enable GitHub Pages (~2 min):** Push `gnome-tavern-gno-40k` to a public GitHub repo under WebinStudio and enable GitHub Pages on `/web` (or static host on Cloudflare Pages / Netlify).
4. **Record 2-Min Demo Video (~5 min):** Follow the exact timestamped shot list in `DEPLOY_AND_SUBMIT.md`.
5. **Submit on DoraHacks (~2 min):** Paste the pre-written BUIDL copy from `DEPLOY_AND_SUBMIT.md` into `https://dorahacks.io/hackathon/gnome-tavern/detail` before **`2026-12-18 01:00 UTC` (`10:00 KST`)**!

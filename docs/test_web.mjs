// Automated verification test suite for HearthEscrow Companion Web App.
// Runs on standard Node.js >= 20 with zero external dependencies.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ONYX_CONFIG,
  DEMO_PERSONAS,
  HearthEscrowSandbox,
  splitByBps,
  allocateProportional,
  splitDispute,
  formatGNOT,
  validateEvidenceUrl,
  buildGnokeyCommand,
  fetchOnyxStatus,
  abciQuery,
} from "./engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let passed = 0;

async function test(name, fn) {
  await fn();
  console.log(`PASS  ${name}`);
  passed++;
}

await test("1. BigInt BPS split exact 1-ugnot conservation matches escrowkit", () => {
  const parts = splitByBps(10_000_007n, [3333, 3333, 3334]);
  const sum = parts.reduce((a, b) => a + b, 0n);
  assert.equal(sum, 10_000_007n);
  assert.throws(() => splitByBps(10_000n, [5000, 4000]), /sum to 10000/);
});

await test("2. Three-way dispute split conserves every ugnot and enforces 500 bps cap", () => {
  const { builderAmt, patronRefund, arbiterAmt } = splitDispute(5_000_003n, 7000, 400);
  assert.equal(builderAmt + patronRefund + arbiterAmt, 5_000_003n);
  assert.throws(() => splitDispute(1000n, 5000, 501), /cannot exceed 500/);
});

await test("3. FormatGNOT exact integer formatting parity with Gno escrowkit", () => {
  assert.equal(formatGNOT(0n), "0.00 GNOT");
  assert.equal(formatGNOT(12_500_000n), "12.50 GNOT");
  assert.equal(formatGNOT(1_000_123n), "1.000123 GNOT");
});

await test("4. URL validator blocks javascript:, data:, and markdown breakout chars", () => {
  assert.equal(validateEvidenceUrl("https://github.com/webinstudio/hearthescrow"), "https://github.com/webinstudio/hearthescrow");
  assert.equal(validateEvidenceUrl("ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi"), "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi");
  assert.throws(() => validateEvidenceUrl("javascript:alert(1)"), /https:\/\/ or ipfs:\/\//);
  assert.throws(() => validateEvidenceUrl("https://evil.com/x)[bad](https://y)"), /disallowed/);
});

await test("5. Sandbox full lifecycle + pro-rata refund + dispute + solvency invariant", () => {
  const sb = new HearthEscrowSandbox();
  const [patron, builder, sponsor, arbiter] = DEMO_PERSONAS.map((p) => p.address);
  assert.equal(sb.getSummary().solvent, true);

  // Create new quest, co-sponsor, cancel open -> exact pro-rata refund
  const pBefore = sb.balances.get(patron);
  const sBefore = sb.balances.get(sponsor);
  const qid = sb.createQuest(patron, {
    title: "Test Pro-Rata Escrow",
    summary: "Verify zero dust leak",
    category: "security",
    arbiter,
    preassignedBuilder: "",
    milestoneTitles: ["Phase 1", "Phase 2"],
    milestoneBps: [4000, 6000],
    depositUgnot: 3_000_000n,
    arbiterFeeBps: 200,
    reviewWindowBlocks: 20,
    durationBlocks: 100,
  });
  sb.topUpQuest(sponsor, qid, 1_000_000n);
  sb.cancelOpenQuest(patron, qid);
  assert.equal(sb.balances.get(patron), pBefore);
  assert.equal(sb.balances.get(sponsor), sBefore);
  assert.equal(sb.getSummary().solvent, true);

  // Resolve pre-seeded disputed Quest #3 as Arbiter
  const r = sb.resolveDispute(arbiter, 3, 0, 7000, "Verified core charts with XML fix pending");
  assert.equal(r.builderAmt + r.patronRefund + r.arbiterAmt, 3_600_000n);
  assert.equal(sb.getSummary().solvent, true);

  // Test Anti-ghosting timeout payout on Quest #1 M2 (already Submitted)
  assert.throws(() => sb.claimTimeoutPayout(builder, 1, 1), /Review window active/);
  sb.advanceBlocks(60);
  const paid = sb.claimTimeoutPayout(builder, 1, 1);
  assert.ok(paid > 0n);
  assert.equal(sb.getSummary().solvent, true);

  // Verify Markdown preview renders cleanly
  const md = sb.renderGnoWebMarkdown("");
  assert.ok(md.includes("HearthEscrow"));
  assert.ok(md.includes("Solvency Invariant Verified"));
});

await test("6. gnokey CLI command builder outputs valid onyx-1 command", () => {
  const cmd = buildGnokeyCommand({
    fn: "CreateQuest",
    args: ["Demo", "Summary", "realms", "g1arb", "", "M1", "10000", 200, 100, 5000],
    sendUgnot: 5_000_000n,
  });
  assert.ok(cmd.includes(`-chainid "${ONYX_CONFIG.chainId}"`));
  assert.ok(cmd.includes(`-remote "${ONYX_CONFIG.rpcUrl}"`));
  assert.ok(cmd.includes(`-send "5000000ugnot"`));
});

await test("7. Static HTML/JS integrity check (all referenced DOM IDs exist in index.html)", () => {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const appJs = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "styles.css"), "utf8");
  assert.ok(css.includes("--bg-canvas") && html.includes("./styles.css") && html.includes("./app.js"));

  const idRegex = /getElementById\("([a-z0-9-]+)"\)/g;
  const missing = [];
  for (const match of appJs.matchAll(idRegex)) {
    const id = match[1];
    // Dynamic IDs created inside renderQuestDetail are exempted
    if (["detail-cli-wrap", "detail-cli-code"].includes(id)) continue;
    if (!html.includes(`id="${id}"`)) {
      missing.push(id);
    }
  }
  assert.deepEqual(missing, [], `Missing DOM IDs in index.html: ${missing.join(", ")}`);
});

await test("8. Live Onyx Testnet RPC (onyx-1) connectivity & ABCI query verification", async () => {
  const st = await fetchOnyxStatus();
  assert.equal(st.network, "onyx-1");
  assert.ok(st.height > 1_000_000, `Expected Onyx height > 1M, got ${st.height}`);
  const files = await abciQuery("vm/qfile", "gno.land/p/nt/avl/v0");
  assert.ok(files.includes("tree.gno"), `Expected avl/v0 tree.gno on Onyx, got: ${files}`);
});

console.log(`\nALL ${passed}/${passed} WEB VERIFICATION TESTS PASSED.`);

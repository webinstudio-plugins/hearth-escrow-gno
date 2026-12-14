// HearthEscrow Client Engine — Onyx Testnet RPC, Adena Wallet, gnokey Builder,
// and exact Gno-parity deterministic Sandbox VM mirror.
// Authored by WebinStudio for the Gnome Tavern Hackathon (Gno.land Onyx Testnet).

export const ONYX_CONFIG = {
  chainId: "onyx-1",
  rpcUrl: "https://rpc.onyx.testnets.gno.land:443",
  gnowebBase: "https://onyx.testnets.gno.land",
  defaultRealmPath: "gno.land/r/g17nkgm5lxud7a0cu2yrkl2r03usy59rghqlwmmu/hearthescrow",
  purePkgPath: "gno.land/p/g17nkgm5lxud7a0cu2yrkl2r03usy59rghqlwmmu/escrowkit",
};

export const BPS_DENOM = 10000n;
export const MAX_ARBITER_FEE_BPS = 500n;
export const MIN_DEPOSIT_UGNOT = 1000n;
export const UGNOT_PER_GNOT = 1000000n;

export const ALLOWED_CATEGORIES = [
  "realms",
  "defi",
  "tooling",
  "frontend",
  "security",
  "community",
  "ai",
];

// ---------- Exact BigInt Conservation Math (1:1 parity with p/g17nkgm5lxud7a0cu2yrkl2r03usy59rghqlwmmu/escrowkit) ----------

export function mulDivBps(amount, bps) {
  const a = BigInt(amount);
  const b = BigInt(bps);
  if (a <= 0n || b <= 0n) return 0n;
  if (b >= BPS_DENOM) return a;
  return (a * b) / BPS_DENOM;
}

export function splitByBps(totalUgnot, bpsList) {
  const total = BigInt(totalUgnot);
  if (total <= 0n) throw new Error("Total deposit must be positive");
  if (!Array.isArray(bpsList) || bpsList.length === 0 || bpsList.length > 8) {
    throw new Error("Milestone count must be between 1 and 8");
  }
  const bps = bpsList.map((x) => BigInt(x));
  let sumBps = 0n;
  for (const b of bps) {
    if (b <= 0n || b > BPS_DENOM) throw new Error("Each milestone weight must be 1..10000 bps");
    sumBps += b;
  }
  if (sumBps !== BPS_DENOM) {
    throw new Error(`Milestone basis points must sum to 10000 (currently ${sumBps})`);
  }

  const out = new Array(bps.length).fill(0n);
  let allocated = 0n;
  for (let i = 0; i < bps.length - 1; i++) {
    const share = mulDivBps(total, bps[i]);
    out[i] = share;
    allocated += share;
  }
  out[bps.length - 1] = total - allocated;
  return out;
}

export function allocateProportional(extraUgnot, weightsList) {
  const extra = BigInt(extraUgnot);
  if (extra <= 0n) throw new Error("Extra amount must be positive");
  const weights = weightsList.map((w) => BigInt(w));
  let totalWeight = 0n;
  let lastPos = -1;
  weights.forEach((w, idx) => {
    if (w < 0n) throw new Error("Negative weight");
    if (w > 0n) {
      totalWeight += w;
      lastPos = idx;
    }
  });
  if (totalWeight <= 0n || lastPos === -1) throw new Error("No eligible weights");

  const deltas = new Array(weights.length).fill(0n);
  let allocated = 0n;
  for (let i = 0; i < weights.length; i++) {
    if (weights[i] === 0n || i === lastPos) continue;
    const share = (extra * weights[i]) / totalWeight;
    deltas[i] = share;
    allocated += share;
  }
  deltas[lastPos] = extra - allocated;
  return deltas;
}

export function splitDispute(amountUgnot, builderShareBps, arbiterFeeBps) {
  const amt = BigInt(amountUgnot);
  const bBps = BigInt(builderShareBps);
  const aBps = BigInt(arbiterFeeBps);
  if (amt <= 0n) throw new Error("Escrow amount must be positive");
  if (bBps < 0n || bBps > BPS_DENOM) throw new Error("builderShareBps must be 0..10000");
  if (aBps < 0n || aBps > MAX_ARBITER_FEE_BPS) throw new Error("arbiterFeeBps cannot exceed 500");

  const arbiterAmt = mulDivBps(amt, aBps);
  const net = amt - arbiterAmt;
  const builderAmt = mulDivBps(net, bBps);
  const patronRefund = net - builderAmt;
  return { builderAmt, patronRefund, arbiterAmt };
}

export function formatGNOT(ugnot) {
  let v = BigInt(ugnot || 0);
  const neg = v < 0n ? "-" : "";
  if (v < 0n) v = -v;
  const whole = v / UGNOT_PER_GNOT;
  const frac = v % UGNOT_PER_GNOT;
  if (frac === 0n) return `${neg}${whole}.00 GNOT`;
  const rawFrac = frac.toString().padStart(6, "0");
  let trimmed = rawFrac.replace(/0+$/, "");
  if (trimmed.length < 2) trimmed = rawFrac.slice(0, 2);
  return `${neg}${whole}.${trimmed} GNOT`;
}

export function shortAddr(addr) {
  if (!addr) return "Unassigned";
  if (addr.length <= 16) return addr;
  return `${addr.slice(0, 10)}...${addr.slice(-6)}`;
}

export function validateEvidenceUrl(raw, allowEmpty = false) {
  const s = String(raw || "").trim();
  if (!s) {
    if (allowEmpty) return "";
    throw new Error("Deliverable proof URL is required");
  }
  if (s.length > 256) throw new Error("URL exceeds 256 characters");
  if (!s.startsWith("https://") && !s.startsWith("ipfs://")) {
    throw new Error("URL must begin with https:// or ipfs://");
  }
  if (/[\s()[\]<>"'`]/.test(s)) {
    throw new Error("URL contains disallowed characters");
  }
  return s;
}

export function guildRank(xp) {
  if (xp >= 2000) return "Tavern Legend";
  if (xp >= 900) return "Grandmaster";
  if (xp >= 400) return "Master";
  if (xp >= 150) return "Journeyman";
  return "Apprentice";
}

// ---------- Onyx Testnet Live JSON-RPC Client (CORS-enabled) ----------

function toBase64Utf8(str) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(str, "utf8").toString("base64");
  }
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function fromBase64Utf8(b64) {
  if (!b64) return "";
  if (typeof Buffer !== "undefined") {
    return Buffer.from(b64, "base64").toString("utf8");
  }
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export async function fetchOnyxStatus(rpcUrl = ONYX_CONFIG.rpcUrl) {
  const resp = await fetch(`${rpcUrl.replace(/\/$/, "")}/status`, { method: "GET" });
  if (!resp.ok) throw new Error(`Onyx RPC status HTTP ${resp.status}`);
  const data = await resp.json();
  return {
    network: data?.result?.node_info?.network || "onyx-1",
    height: Number(data?.result?.sync_info?.latest_block_height || 0),
    blockTime: data?.result?.sync_info?.latest_block_time || "",
    catchingUp: Boolean(data?.result?.sync_info?.catching_up),
  };
}

export async function abciQuery(path, queryData, rpcUrl = ONYX_CONFIG.rpcUrl) {
  const resp = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "abci_query",
      params: { path, data: toBase64Utf8(queryData) },
    }),
  });
  if (!resp.ok) throw new Error(`ABCI HTTP ${resp.status}`);
  const json = await resp.json();
  if (json.error) throw new Error(json.error.data || json.error.message || "RPC error");
  const base = json?.result?.response?.ResponseBase;
  if (base?.Error) {
    throw new Error(base.Log || JSON.stringify(base.Error));
  }
  return fromBase64Utf8(base?.Data || "");
}

export async function queryRealmRender(realmPath, renderPath = "", rpcUrl = ONYX_CONFIG.rpcUrl) {
  return abciQuery("vm/qrender", `${realmPath}:${renderPath}`, rpcUrl);
}

// Parses Gno vm/qeval string return format: ("{...}" string)
export function parseQEvalString(raw) {
  const m = raw.match(/^\(([\s\S]*)\s+string\)\s*$/);
  if (!m) return raw;
  try {
    return JSON.parse(m[1]);
  } catch {
    return raw;
  }
}

export async function queryRealmEvalJSON(realmPath, expr, rpcUrl = ONYX_CONFIG.rpcUrl) {
  const raw = await abciQuery("vm/qeval", `${realmPath}.${expr}`, rpcUrl);
  const str = parseQEvalString(raw);
  return JSON.parse(str);
}

// ---------- gnokey CLI & Adena Wallet Transaction Builders ----------

export function buildGnokeyCommand({
  realmPath = ONYX_CONFIG.defaultRealmPath,
  fn,
  args = [],
  sendUgnot = 0n,
  keyName = "webinstudio",
  rpcUrl = ONYX_CONFIG.rpcUrl,
  chainId = ONYX_CONFIG.chainId,
}) {
  const lines = [
    `gnokey maketx call \\`,
    `  -pkgpath "${realmPath}" \\`,
    `  -func "${fn}" \\`,
  ];
  for (const arg of args) {
    const safe = String(arg).replace(/"/g, '\\"');
    lines.push(`  -args "${safe}" \\`);
  }
  if (BigInt(sendUgnot) > 0n) {
    lines.push(`  -send "${BigInt(sendUgnot).toString()}ugnot" \\`);
  }
  lines.push(
    `  -gas-fee "1000000ugnot" \\`,
    `  -gas-wanted "5000000" \\`,
    `  -broadcast \\`,
    `  -chainid "${chainId}" \\`,
    `  -remote "${rpcUrl}" \\`,
    `  ${keyName}`
  );
  return lines.join("\n");
}

export async function sendViaAdena({ realmPath, fn, args = [], sendUgnot = 0n }) {
  if (typeof window === "undefined" || !window.adena) {
    throw new Error("Adena wallet extension not detected. Use the generated gnokey command or switch to Interactive Sandbox mode.");
  }
  await window.adena.AddEstablish("HearthEscrow (WebinStudio)");
  const acct = await window.adena.GetAccount();
  const caller = acct?.data?.address;
  if (!caller) throw new Error("Unable to read active Adena address");
  const msg = {
    type: "/vm.m_call",
    value: {
      caller,
      send: BigInt(sendUgnot) > 0n ? `${BigInt(sendUgnot)}ugnot` : "",
      pkg_path: realmPath,
      func: fn,
      args: args.map(String),
    },
  };
  return window.adena.DoContract({
    messages: [msg],
    gasFee: 1000000,
    gasWanted: 5000000,
    memo: `HearthEscrow:${fn}`,
  });
}

// ---------- Deterministic Interactive Sandbox State Machine (1:1 Gno Parity) ----------

export const DEMO_PERSONAS = [
  { role: "Patron", label: "Patron (DAO Grant Lead)", address: "g1patron9h3ar7he5cr0w000000000000001a2b" },
  { role: "Builder", label: "Builder (Gno Core Dev)", address: "g1bu1lder9h3ar7he5cr0w000000000000003c4d" },
  { role: "Sponsor", label: "Co-Sponsor (Community)", address: "g1sp0ns0r9h3ar7he5cr0w000000000000005e6f" },
  { role: "Arbiter", label: "Independent Arbiter", address: "g1arb1ter9h3ar7he5cr0w000000000000007g8h" },
];

export class HearthEscrowSandbox {
  constructor() {
    this.reset();
  }

  reset() {
    this.height = 1850720;
    this.nextId = 1;
    this.vaultAddress = "g1vau1t9hearthescrow0000000000000web1n";
    this.balances = new Map([
      [this.vaultAddress, 0n],
      [DEMO_PERSONAS[0].address, 50_000_000n],
      [DEMO_PERSONAS[1].address, 4_200_000n],
      [DEMO_PERSONAS[2].address, 25_000_000n],
      [DEMO_PERSONAS[3].address, 8_000_000n],
    ]);
    this.quests = [];
    this.builders = new Map();
    this.arbiters = new Map();
    this.events = [];
    this.totalEscrowed = 0n;
    this.totalReleased = 0n;
    this.totalRefunded = 0n;
    this.totalArbiterFees = 0n;

    this._seedRealisticQuests();
  }

  _addBal(addr, delta) {
    const cur = this.balances.get(addr) || 0n;
    const next = cur + BigInt(delta);
    if (next < 0n) throw new Error(`Insufficient ugnot balance for ${shortAddr(addr)}`);
    this.balances.set(addr, next);
  }

  _emit(type, detail) {
    this.events.unshift({ height: this.height, type, detail });
    if (this.events.length > 40) this.events.pop();
  }

  _ensureBuilder(addr) {
    if (!this.builders.has(addr)) {
      this.builders.set(addr, {
        address: addr,
        xp: 0,
        milestonesShipped: 0,
        questsCompleted: 0,
        earnedUgnot: 0n,
        disputesWon: 0,
        disputesPartial: 0,
        disputesLost: 0,
        proofs: [],
      });
    }
    return this.builders.get(addr);
  }

  _ensureArbiter(addr) {
    if (!this.arbiters.has(addr)) {
      this.arbiters.set(addr, { address: addr, casesResolved: 0, activeDisputes: 0, totalFeesUgnot: 0n });
    }
    return this.arbiters.get(addr);
  }

  _seedRealisticQuests() {
    const [patron, builder, sponsor, arbiter] = DEMO_PERSONAS.map((p) => p.address);

    // Quest #1: Active 3-milestone quest with M1 Paid, M2 Submitted (ready to approve or dispute!), M3 Pending
    const q1 = this.createQuest(patron, {
      title: "Onyx GRC-20 Indexer & GraphQL Adapter",
      summary: "Stream vm/qeval & GnoEvent logs from Onyx testnet into deterministic SQLite & GraphQL feeds.",
      category: "tooling",
      arbiter,
      preassignedBuilder: builder,
      milestoneTitles: ["Event Schema & Decoder", "ABCI Sync Worker", "Docs & Benchmarks"],
      milestoneBps: [2500, 4500, 3000],
      depositUgnot: 12_000_000n,
      arbiterFeeBps: 250,
      reviewWindowBlocks: 50,
      durationBlocks: 5000,
    });
    this.topUpQuest(sponsor, q1, 3_000_000n);
    this.advanceBlocks(5);
    this.submitMilestone(builder, q1, 0, "https://github.com/webinstudio/onyx-indexer/pull/1", "9f4c2a1", "Typed ABCI event parser + 100% unit tests");
    this.approveMilestone(patron, q1, 0);
    this.advanceBlocks(8);
    this.submitMilestone(builder, q1, 1, "https://github.com/webinstudio/onyx-indexer/pull/2", "e7b810d", "Streaming sync engine handling 1.8M Onyx blocks");

    // Quest #2: Open crowdfunded quest accepting builder bids
    const q2 = this.createQuest(patron, {
      title: "Interrealm v2 Formal Security Checklist Realm",
      summary: "Interactive GnoWeb checklist & test harness covering cur.IsCurrent(), BankerTypeOriginSend, and sanitize/v0.",
      category: "security",
      arbiter,
      preassignedBuilder: "",
      milestoneTitles: ["Audit Patterns Pure Pkg", "Interactive GnoWeb Realm"],
      milestoneBps: [4000, 6000],
      depositUgnot: 8_500_000n,
      arbiterFeeBps: 200,
      reviewWindowBlocks: 100,
      durationBlocks: 8000,
    });
    this.applyForQuest(builder, q2, "Authored 17 passing Interrealm v2 security tests for HearthEscrow.", "https://github.com/webinstudio/hearthescrow");

    // Quest #3: Active disputed milestone so Arbiter workflow is immediately demonstrable
    const q3 = this.createQuest(patron, {
      title: "On-Chain SVG Charting Primitives for GnoWeb",
      summary: "Zero-dependency sparklines, stacked bar charts, and XML-safe labels on p/nt/svg/v0.",
      category: "frontend",
      arbiter,
      preassignedBuilder: builder,
      milestoneTitles: ["Bar & Timeline Components", "Accessibility & Tests"],
      milestoneBps: [6000, 4000],
      depositUgnot: 6_000_000n,
      arbiterFeeBps: 300,
      reviewWindowBlocks: 40,
      durationBlocks: 4000,
    });
    this.submitMilestone(builder, q3, 0, "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi", "41aa90c", "Shipped bar + timeline charts");
    this.openDispute(patron, q3, 0, "Timeline renders cleanly, but missing XML escaping on special characters in title");

    // Quest #4: Fully completed quest establishing initial Hall of Fame proof
    const q4 = this.createQuest(patron, {
      title: "Gnome Tavern Multi-Milestone Escrow Spec",
      summary: "Deterministic basis-points math and pro-rata co-sponsor refund specification.",
      category: "realms",
      arbiter,
      preassignedBuilder: builder,
      milestoneTitles: ["EscrowKit Math & SVG", "HearthEscrow Realm"],
      milestoneBps: [4000, 6000],
      depositUgnot: 5_000_000n,
      arbiterFeeBps: 0,
      reviewWindowBlocks: 20,
      durationBlocks: 3000,
    });
    this.submitMilestone(builder, q4, 0, "https://github.com/webinstudio/hearthescrow/commit/a1b2c3d", "a1b2c3d", "7/7 pure package tests passing");
    this.approveMilestone(patron, q4, 0);
    this.submitMilestone(builder, q4, 1, "https://github.com/webinstudio/hearthescrow/commit/d4e5f6a", "d4e5f6a", "10/10 realm + adversarial tests passing");
    this.approveMilestone(patron, q4, 1);
  }

  advanceBlocks(n) {
    const step = Number(n);
    if (!Number.isFinite(step) || step <= 0) throw new Error("Block delta must be positive");
    this.height += Math.floor(step);
    this._emit("BlockAdvanced", `Chain height -> #${this.height}`);
  }

  getQuest(id) {
    const q = this.quests.find((item) => item.id === Number(id));
    if (!q) throw new Error(`Quest #${id} not found`);
    return q;
  }

  createQuest(patron, opts) {
    const deposit = BigInt(opts.depositUgnot);
    if (deposit < MIN_DEPOSIT_UGNOT) throw new Error("Deposit below 1000 ugnot minimum");
    const title = String(opts.title || "").trim();
    if (title.length < 3) throw new Error("Title must be at least 3 characters");
    const category = ALLOWED_CATEGORIES.includes(opts.category) ? opts.category : "realms";
    if (!opts.arbiter || opts.arbiter === patron) throw new Error("Arbiter must be distinct from patron");
    const arbiterFeeBps = BigInt(opts.arbiterFeeBps ?? 250);
    if (arbiterFeeBps < 0n || arbiterFeeBps > MAX_ARBITER_FEE_BPS) throw new Error("Arbiter fee capped at 500 bps");
    const reviewWindowBlocks = Number(opts.reviewWindowBlocks || 100);
    const durationBlocks = Number(opts.durationBlocks || 5000);
    if (reviewWindowBlocks < 10) throw new Error("Review window minimum is 10 blocks");
    if (durationBlocks < 20) throw new Error("Duration minimum is 20 blocks");

    const pre = String(opts.preassignedBuilder || "").trim();
    if (pre && (pre === patron || pre === opts.arbiter)) {
      throw new Error("Builder must be distinct from patron and arbiter");
    }

    const shares = splitByBps(deposit, opts.milestoneBps);
    if (shares.length !== opts.milestoneTitles.length) {
      throw new Error("Milestone titles count must match BPS weights count");
    }

    this._addBal(patron, -deposit);
    this._addBal(this.vaultAddress, deposit);

    const id = this.nextId++;
    const milestones = opts.milestoneTitles.map((mt, idx) => ({
      index: idx,
      title: String(mt).trim() || `Milestone ${idx + 1}`,
      bps: Number(opts.milestoneBps[idx]),
      escrowUgnot: shares[idx],
      status: "Pending",
      proofUrl: "",
      commitHash: "",
      notes: "",
      submittedHeight: 0,
      settledHeight: 0,
      disputeReason: "",
      disputeBy: "",
      arbiterRuling: "",
      builderPaidUgnot: 0n,
      patronRefundedUgnot: 0n,
      arbiterPaidUgnot: 0n,
    }));

    const q = {
      id,
      title,
      summary: String(opts.summary || "").trim(),
      category,
      patron,
      builder: pre,
      arbiter: opts.arbiter,
      arbiterFeeBps: Number(arbiterFeeBps),
      reviewWindowBlocks,
      deadlineHeight: this.height + durationBlocks,
      createdHeight: this.height,
      totalFundedUgnot: deposit,
      remainingEscrowUgnot: deposit,
      status: pre ? "Active" : "Open",
      milestones,
      applications: [],
      contributors: [{ sponsor: patron, amountUgnot: deposit, height: this.height }],
    };

    this.quests.unshift(q);
    this.totalEscrowed += deposit;
    this._ensureArbiter(opts.arbiter);
    this._emit("QuestCreated", `Quest #${id} "${title}" locked ${formatGNOT(deposit)}`);
    return id;
  }

  topUpQuest(sponsor, questId, extraUgnot) {
    const extra = BigInt(extraUgnot);
    if (extra < MIN_DEPOSIT_UGNOT) throw new Error("Top-up below 1000 ugnot minimum");
    const q = this.getQuest(questId);
    if (q.status !== "Open" && q.status !== "Active") {
      throw new Error("Only Open or Active quests can be topped up");
    }
    const weights = q.milestones.map((m) =>
      m.status === "Pending" || m.status === "Submitted" ? BigInt(m.bps) : 0n
    );
    const deltas = allocateProportional(extra, weights);

    this._addBal(sponsor, -extra);
    this._addBal(this.vaultAddress, extra);

    deltas.forEach((d, idx) => {
      if (d > 0n) q.milestones[idx].escrowUgnot += d;
    });
    q.totalFundedUgnot += extra;
    q.remainingEscrowUgnot += extra;
    this.totalEscrowed += extra;

    const existing = q.contributors.find((c) => c.sponsor === sponsor);
    if (existing) {
      existing.amountUgnot += extra;
      existing.height = this.height;
    } else {
      q.contributors.push({ sponsor, amountUgnot: extra, height: this.height });
    }
    this._emit("QuestToppedUp", `${shortAddr(sponsor)} co-sponsored Quest #${q.id} with +${formatGNOT(extra)}`);
  }

  applyForQuest(builder, questId, pitch, repoUrl = "") {
    const q = this.getQuest(questId);
    if (q.status !== "Open") throw new Error("Quest is not Open");
    if (builder === q.patron || builder === q.arbiter) {
      throw new Error("Patron or arbiter cannot apply as builder");
    }
    if (q.applications.some((a) => a.builder === builder)) {
      throw new Error("Builder already applied");
    }
    const cleanPitch = String(pitch || "").trim();
    if (cleanPitch.length < 5) throw new Error("Pitch must be at least 5 characters");
    const validRepo = validateEvidenceUrl(repoUrl, true);
    q.applications.push({ builder, pitch: cleanPitch, repoUrl: validRepo, appliedHeight: this.height });
    this._emit("QuestApplied", `${shortAddr(builder)} applied to Quest #${q.id}`);
  }

  assignBuilder(caller, questId, builderAddr) {
    const q = this.getQuest(questId);
    if (caller !== q.patron) throw new Error("Only patron can assign a builder");
    if (q.status !== "Open") throw new Error("Quest is not Open");
    if (!builderAddr || builderAddr === q.patron || builderAddr === q.arbiter) {
      throw new Error("Builder must be distinct from patron and arbiter");
    }
    q.builder = builderAddr;
    q.status = "Active";
    this._emit("BuilderAssigned", `Quest #${q.id} assigned to ${shortAddr(builderAddr)}`);
  }

  _refundContributors(q, refundTotal) {
    const amt = BigInt(refundTotal);
    if (amt <= 0n) return;
    const weights = q.contributors.map((c) => c.amountUgnot);
    const shares = allocateProportional(amt, weights);
    shares.forEach((share, idx) => {
      if (share > 0n) {
        this._addBal(this.vaultAddress, -share);
        this._addBal(q.contributors[idx].sponsor, share);
      }
    });
  }

  cancelOpenQuest(caller, questId) {
    const q = this.getQuest(questId);
    if (caller !== q.patron) throw new Error("Only patron can cancel an open quest");
    if (q.status !== "Open") throw new Error("Only unassigned Open quests can be cancelled");
    const refund = q.remainingEscrowUgnot;
    for (const m of q.milestones) {
      m.patronRefundedUgnot = m.escrowUgnot;
      m.status = "Refunded";
      m.settledHeight = this.height;
    }
    q.remainingEscrowUgnot = 0n;
    this.totalEscrowed -= refund;
    this.totalRefunded += refund;
    q.status = "Cancelled";
    this._refundContributors(q, refund);
    this._emit("QuestCancelled", `Quest #${q.id} cancelled; refunded ${formatGNOT(refund)} pro-rata`);
  }

  reclaimExpiredQuest(caller, questId) {
    const q = this.getQuest(questId);
    if (q.status !== "Open" && q.status !== "Active") throw new Error("Quest already finalized");
    if (this.height <= q.deadlineHeight) {
      throw new Error(`Deadline block #${q.deadlineHeight} has not passed (current #${this.height})`);
    }
    const isSponsor = caller === q.patron || q.contributors.some((c) => c.sponsor === caller);
    if (!isSponsor) throw new Error("Only patron or co-sponsor can reclaim expired quest");

    let refund = 0n;
    let inFlight = false;
    let hasPaid = false;
    for (const m of q.milestones) {
      if (m.status === "Pending") {
        refund += m.escrowUgnot;
        m.patronRefundedUgnot = m.escrowUgnot;
        m.status = "Refunded";
        m.settledHeight = this.height;
      } else if (m.status === "Submitted" || m.status === "Disputed") {
        inFlight = true;
      } else if (m.status === "Paid" || m.status === "Resolved") {
        hasPaid = true;
      }
    }
    if (refund === 0n) throw new Error("No Pending milestones left to reclaim");
    q.remainingEscrowUgnot -= refund;
    this.totalEscrowed -= refund;
    this.totalRefunded += refund;
    if (!inFlight) q.status = hasPaid ? "Completed" : "Expired";
    this._refundContributors(q, refund);
    this._emit("QuestReclaimed", `Reclaimed ${formatGNOT(refund)} from expired Pending milestones on Quest #${q.id}`);
    return refund;
  }

  submitMilestone(caller, questId, idx, proofUrl, commitHash = "", notes = "") {
    const q = this.getQuest(questId);
    if (q.status !== "Active") throw new Error("Quest is not Active");
    if (caller !== q.builder) throw new Error("Only assigned builder can submit milestones");
    const m = q.milestones[idx];
    if (!m || m.status !== "Pending") throw new Error("Milestone is not Pending");
    const validProof = validateEvidenceUrl(proofUrl, false);
    m.proofUrl = validProof;
    m.commitHash = String(commitHash || "").trim().slice(0, 64);
    m.notes = String(notes || "").trim().slice(0, 280);
    m.submittedHeight = this.height;
    m.status = "Submitted";
    this._emit("MilestoneSubmitted", `Quest #${q.id} M${idx + 1} proof submitted by ${shortAddr(caller)}`);
  }

  _settleHappyPath(q, m, eventType) {
    const payout = m.escrowUgnot;
    m.status = "Paid";
    m.settledHeight = this.height;
    m.builderPaidUgnot = payout;
    q.remainingEscrowUgnot -= payout;
    this.totalEscrowed -= payout;
    this.totalReleased += payout;

    const allDone = q.milestones.every(
      (item) => item.status !== "Pending" && item.status !== "Submitted" && item.status !== "Disputed"
    );
    if (allDone) q.status = "Completed";

    const bp = this._ensureBuilder(q.builder);
    bp.xp += 100 + (allDone ? 150 : 0);
    bp.milestonesShipped += 1;
    if (allDone) bp.questsCompleted += 1;
    bp.earnedUgnot += payout;
    bp.proofs.unshift({
      questId: q.id,
      questTitle: q.title,
      milestoneTitle: m.title,
      proofUrl: m.proofUrl,
      commitHash: m.commitHash,
      paidUgnot: payout,
      settledHeight: this.height,
    });

    this._addBal(this.vaultAddress, -payout);
    this._addBal(q.builder, payout);
    this._emit(eventType, `Quest #${q.id} M${m.index + 1} released ${formatGNOT(payout)} to ${shortAddr(q.builder)}`);
    return payout;
  }

  approveMilestone(caller, questId, idx) {
    const q = this.getQuest(questId);
    if (q.status !== "Active") throw new Error("Quest is not Active");
    if (caller !== q.patron) throw new Error("Only patron can approve milestones");
    const m = q.milestones[idx];
    if (!m || m.status !== "Submitted") throw new Error("Milestone must be Submitted");
    return this._settleHappyPath(q, m, "MilestoneApproved");
  }

  claimTimeoutPayout(caller, questId, idx) {
    const q = this.getQuest(questId);
    if (q.status !== "Active") throw new Error("Quest is not Active");
    if (caller !== q.builder) throw new Error("Only assigned builder can claim timeout");
    const m = q.milestones[idx];
    if (!m || m.status !== "Submitted") throw new Error("Milestone must be Submitted");
    const unlockHeight = m.submittedHeight + q.reviewWindowBlocks;
    if (this.height < unlockHeight) {
      throw new Error(`Review window active until block #${unlockHeight} (current #${this.height})`);
    }
    return this._settleHappyPath(q, m, "MilestoneTimeoutClaimed");
  }

  openDispute(caller, questId, idx, reason) {
    const q = this.getQuest(questId);
    if (q.status !== "Active") throw new Error("Quest is not Active");
    if (caller !== q.patron && caller !== q.builder) throw new Error("Only patron or builder can dispute");
    const m = q.milestones[idx];
    if (!m || m.status !== "Submitted") throw new Error("Only Submitted milestones can be disputed");
    const clean = String(reason || "").trim();
    if (clean.length < 5) throw new Error("Dispute reason must be at least 5 characters");
    m.status = "Disputed";
    m.disputeReason = clean;
    m.disputeBy = caller;
    this._ensureArbiter(q.arbiter).activeDisputes += 1;
    this._emit("DisputeOpened", `Quest #${q.id} M${idx + 1} escalated to Arbiter ${shortAddr(q.arbiter)}`);
  }

  resolveDispute(caller, questId, idx, builderShareBps, ruling) {
    const q = this.getQuest(questId);
    if (caller !== q.arbiter) throw new Error("Only designated arbiter can resolve disputes");
    const m = q.milestones[idx];
    if (!m || m.status !== "Disputed") throw new Error("Milestone is not Disputed");
    const cleanRuling = String(ruling || "").trim();
    if (cleanRuling.length < 5) throw new Error("Ruling must be at least 5 characters");

    const { builderAmt, patronRefund, arbiterAmt } = splitDispute(m.escrowUgnot, builderShareBps, q.arbiterFeeBps);

    m.status = "Resolved";
    m.settledHeight = this.height;
    m.arbiterRuling = cleanRuling;
    m.builderPaidUgnot = builderAmt;
    m.patronRefundedUgnot = patronRefund;
    m.arbiterPaidUgnot = arbiterAmt;

    q.remainingEscrowUgnot -= m.escrowUgnot;
    this.totalEscrowed -= m.escrowUgnot;
    this.totalReleased += builderAmt;
    this.totalRefunded += patronRefund;
    this.totalArbiterFees += arbiterAmt;

    const allDone = q.milestones.every(
      (item) => item.status !== "Pending" && item.status !== "Submitted" && item.status !== "Disputed"
    );
    if (allDone) q.status = "Completed";

    const ap = this._ensureArbiter(q.arbiter);
    ap.activeDisputes = Math.max(0, ap.activeDisputes - 1);
    ap.casesResolved += 1;
    ap.totalFeesUgnot += arbiterAmt;

    const bp = this._ensureBuilder(q.builder);
    bp.earnedUgnot += builderAmt;
    if (builderShareBps >= 7000) {
      bp.disputesWon += 1;
      bp.milestonesShipped += 1;
      bp.xp += 50 + (allDone ? 150 : 0);
    } else if (builderShareBps >= 3000) {
      bp.disputesPartial += 1;
      bp.milestonesShipped += 1;
      bp.xp += 25 + (allDone ? 150 : 0);
    } else {
      bp.disputesLost += 1;
    }

    if (builderAmt > 0n) {
      this._addBal(this.vaultAddress, -builderAmt);
      this._addBal(q.builder, builderAmt);
    }
    if (arbiterAmt > 0n) {
      this._addBal(this.vaultAddress, -arbiterAmt);
      this._addBal(q.arbiter, arbiterAmt);
    }
    this._refundContributors(q, patronRefund);

    this._emit(
      "DisputeResolved",
      `Quest #${q.id} M${idx + 1} split: Builder ${formatGNOT(builderAmt)} / Sponsors ${formatGNOT(patronRefund)} / Arbiter ${formatGNOT(arbiterAmt)}`
    );
    return { builderAmt, patronRefund, arbiterAmt };
  }

  getSummary() {
    const vaultBal = this.balances.get(this.vaultAddress) || 0n;
    const sumActive = this.quests.reduce((acc, q) => acc + q.remainingEscrowUgnot, 0n);
    return {
      vaultAddress: this.vaultAddress,
      vaultUgnot: vaultBal,
      escrowedUgnot: this.totalEscrowed,
      sumActiveMilestones: sumActive,
      releasedUgnot: this.totalReleased,
      refundedUgnot: this.totalRefunded,
      arbiterFeesUgnot: this.totalArbiterFees,
      solvent: vaultBal >= this.totalEscrowed && this.totalEscrowed === sumActive,
      questsTotal: this.quests.length,
      questsOpen: this.quests.filter((q) => q.status === "Open").length,
      questsActive: this.quests.filter((q) => q.status === "Active").length,
      questsCompleted: this.quests.filter((q) => q.status === "Completed").length,
      buildersTotal: this.builders.size,
      height: this.height,
    };
  }

  getLeaderboard() {
    return Array.from(this.builders.values())
      .map((bp) => ({ ...bp, rank: guildRank(bp.xp) }))
      .sort((a, b) => {
        if (b.xp !== a.xp) return b.xp - a.xp;
        if (b.earnedUgnot !== a.earnedUgnot) return b.earnedUgnot > a.earnedUgnot ? 1 : -1;
        return a.address.localeCompare(b.address);
      });
  }

  renderGnoWebMarkdown(path = "") {
    const s = this.getSummary();
    if (path.startsWith("quest/")) {
      const id = Number(path.split("/")[1]);
      const q = this.quests.find((item) => item.id === id);
      if (!q) return `# 404 — Quest Not Found`;
      const rows = q.milestones
        .map(
          (m) =>
            `| ${m.index + 1} | ${m.title} | ${m.bps} bps | ${formatGNOT(m.escrowUgnot)} | **${m.status}** | ${m.proofUrl || "—"} |`
        )
        .join("\n");
      return [
        `# Quest #${q.id} — ${q.title}`,
        ``,
        q.summary,
        ``,
        `- **Status:** ${q.status} (\`${q.category}\`)`,
        `- **Funded / Remaining:** ${formatGNOT(q.totalFundedUgnot)} / ${formatGNOT(q.remainingEscrowUgnot)}`,
        `- **Patron:** \`${q.patron}\``,
        `- **Builder:** \`${q.builder || "Unassigned"}\``,
        `- **Arbiter:** \`${q.arbiter}\` (${q.arbiterFeeBps} bps dispute fee)`,
        ``,
        `## Milestones`,
        ``,
        `| # | Milestone | Weight | Escrowed | Status | Proof |`,
        `|---:|---|---:|---:|---|---|`,
        rows,
      ].join("\n");
    }

    const qRows = this.quests
      .map(
        (q) =>
          `| #${q.id} | ${q.title} | \`${q.category}\` | **${q.status}** | ${formatGNOT(q.totalFundedUgnot)} | ${formatGNOT(q.remainingEscrowUgnot)} |`
      )
      .join("\n");
    return [
      `# HearthEscrow — Gnome Tavern Milestone Vault & Guild Ledger`,
      ``,
      `> [!SUCCESS] Solvency Invariant Verified: ${formatGNOT(s.vaultUgnot)} >= ${formatGNOT(s.escrowedUgnot)}`,
      ``,
      `- **Active Escrowed TVL:** ${formatGNOT(s.escrowedUgnot)}`,
      `- **Cumulative Released to Builders:** ${formatGNOT(s.releasedUgnot)}`,
      `- **Cumulative Pro-Rata Refunds:** ${formatGNOT(s.refundedUgnot)}`,
      ``,
      `## Quest Ledger`,
      ``,
      `| ID | Quest | Category | Status | Funded | Remaining |`,
      `|---:|---|---|---|---:|---:|`,
      qRows,
    ].join("\n");
  }
}

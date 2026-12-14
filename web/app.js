import {
  ONYX_CONFIG,
  DEMO_PERSONAS,
  HearthEscrowSandbox,
  formatGNOT,
  shortAddr,
  splitByBps,
  splitDispute,
  fetchOnyxStatus,
  queryRealmRender,
  queryRealmEvalJSON,
  buildGnokeyCommand,
  sendViaAdena,
} from "./engine.js";

const sandbox = new HearthEscrowSandbox();

const state = {
  mode: "sandbox", // "sandbox" | "live"
  view: "quests",  // "quests" | "create" | "leaderboard" | "audit"
  personaIndex: 0,
  selectedQuestId: 1,
  selectedBuilder: DEMO_PERSONAS[1].address,
  search: "",
  statusFilter: "",
  categoryFilter: "",
  liveRealmPath: ONYX_CONFIG.defaultRealmPath,
  liveStatus: null,
  liveSummary: null,
  liveQuests: [],
  liveLeaderboard: [],
  liveRenderText: "",
  liveError: "",
  builderRows: [
    { title: "Architecture & Pure Package", bps: 3000 },
    { title: "Core Realm & Unit Tests", bps: 4500 },
    { title: "GnoWeb UI & Documentation", bps: 2500 },
  ],
};

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function badgeClass(status) {
  return `badge badge-${String(status || "pending").toLowerCase()}`;
}

function showFeedback(message, ok = true) {
  const banner = document.getElementById("feedback-banner");
  const text = document.getElementById("feedback-text");
  banner.classList.remove("hidden", "ok", "err");
  banner.classList.add(ok ? "ok" : "err");
  text.textContent = message;
}

function clearFeedback() {
  document.getElementById("feedback-banner").classList.add("hidden");
}

function activePersona() {
  return DEMO_PERSONAS[state.personaIndex] || DEMO_PERSONAS[0];
}

// ---------- Data Accessors (Sandbox vs Live Onyx) ----------

function getSummaryData() {
  if (state.mode === "sandbox") {
    return sandbox.getSummary();
  }
  if (state.liveSummary) {
    return {
      vaultAddress: state.liveSummary.vault || "—",
      vaultUgnot: BigInt(state.liveSummary.vault_ugnot || 0),
      escrowedUgnot: BigInt(state.liveSummary.escrowed_ugnot || 0),
      sumActiveMilestones: BigInt(state.liveSummary.escrowed_ugnot || 0),
      releasedUgnot: BigInt(state.liveSummary.released_ugnot || 0),
      refundedUgnot: BigInt(state.liveSummary.refunded_ugnot || 0),
      arbiterFeesUgnot: BigInt(state.liveSummary.arbiter_fees_ugnot || 0),
      solvent: Boolean(state.liveSummary.solvent),
      questsTotal: state.liveSummary.quests_total || 0,
      questsOpen: state.liveSummary.quests_open || 0,
      questsActive: state.liveSummary.quests_active || 0,
      questsCompleted: state.liveSummary.quests_completed || 0,
      buildersTotal: state.liveSummary.builders_total || 0,
      height: state.liveStatus?.height || 0,
    };
  }
  return {
    vaultAddress: "Not synced yet",
    vaultUgnot: 0n,
    escrowedUgnot: 0n,
    sumActiveMilestones: 0n,
    releasedUgnot: 0n,
    refundedUgnot: 0n,
    arbiterFeesUgnot: 0n,
    solvent: true,
    questsTotal: 0,
    questsOpen: 0,
    questsActive: 0,
    questsCompleted: 0,
    buildersTotal: 0,
    height: state.liveStatus?.height || 0,
  };
}

function getQuestsList() {
  if (state.mode === "sandbox") return sandbox.quests;
  return state.liveQuests.map((q) => ({
    id: q.id,
    title: q.title,
    summary: q.summary,
    category: q.category,
    status: q.status,
    patron: q.patron,
    builder: q.builder,
    arbiter: q.arbiter,
    arbiterFeeBps: q.arbiter_fee_bps,
    reviewWindowBlocks: q.review_window,
    deadlineHeight: q.deadline_height,
    createdHeight: q.created_height,
    totalFundedUgnot: BigInt(q.total_funded_ugnot || 0),
    remainingEscrowUgnot: BigInt(q.remaining_escrow_ugnot || 0),
    milestones: (q.milestones || []).map((m) => ({
      index: m.index,
      title: m.title,
      bps: m.bps,
      escrowUgnot: BigInt(m.escrow_ugnot || 0),
      status: m.status,
      proofUrl: m.proof_url,
      commitHash: m.commit_hash,
      submittedHeight: m.submitted_height,
      settledHeight: m.settled_height,
      builderPaidUgnot: BigInt(m.builder_paid_ugnot || 0),
    })),
    applications: [],
    contributors: [],
  }));
}

function getLeaderboardList() {
  if (state.mode === "sandbox") return sandbox.getLeaderboard();
  return state.liveLeaderboard.map((b) => ({
    address: b.address,
    rank: b.rank,
    xp: b.xp,
    milestonesShipped: b.milestones_shipped,
    questsCompleted: b.quests_completed,
    earnedUgnot: BigInt(b.earned_ugnot || 0),
    disputesWon: b.disputes_won || 0,
    disputesPartial: 0,
    disputesLost: b.disputes_lost || 0,
    proofs: [],
  }));
}

// ---------- Live Onyx Testnet Sync ----------

async function syncLiveOnyx() {
  const realmPath = document.getElementById("live-realm-input").value.trim() || ONYX_CONFIG.defaultRealmPath;
  state.liveRealmPath = realmPath;
  state.liveError = "";
  showFeedback(`Querying ${ONYX_CONFIG.rpcUrl} for ${realmPath}...`, true);

  try {
    const status = await fetchOnyxStatus();
    state.liveStatus = status;
    document.getElementById("live-chain-id").textContent = status.network;
    document.getElementById("live-block-height").textContent = `#${status.height.toLocaleString()}`;

    try {
      const [summary, quests, lb, rendered] = await Promise.all([
        queryRealmEvalJSON(realmPath, "GetProtocolSummaryJSON()"),
        queryRealmEvalJSON(realmPath, "GetQuestsJSON(0,20)"),
        queryRealmEvalJSON(realmPath, "GetLeaderboardJSON(20)"),
        queryRealmRender(realmPath, ""),
      ]);
      state.liveSummary = summary;
      state.liveQuests = quests;
      state.liveLeaderboard = lb;
      state.liveRenderText = rendered;
      if (quests.length > 0) state.selectedQuestId = quests[0].id;
      showFeedback(`Synced ${realmPath} on ${status.network} at block #${status.height.toLocaleString()}.`, true);
    } catch (realmErr) {
      state.liveSummary = null;
      state.liveQuests = [];
      state.liveLeaderboard = [];
      state.liveRenderText = `Connected to live Onyx Testnet (${status.network}, block #${status.height}).\n\nRealm "${realmPath}" is not deployed yet on-chain.\nFollow DEPLOY_AND_SUBMIT.md to publish p/webinstudio/escrowkit and r/webinstudio/hearthescrow, or switch to Interactive Sandbox mode to inspect the full protocol live.\n\nRPC response:\n${realmErr.message}`;
      state.liveError = realmErr.message;
      showFeedback(`Onyx RPC live (block #${status.height}), but realm "${realmPath}" is not published yet. See Solvency & GnoWeb view.`, false);
    }
  } catch (err) {
    state.liveError = err.message;
    showFeedback(`Unable to reach Onyx RPC: ${err.message}`, false);
  }
  renderAll();
}

// ---------- Render Functions ----------

function renderTopAndRail() {
  const summary = getSummaryData();
  const dot = document.getElementById("solvency-dot");
  const label = document.getElementById("solvency-label");
  dot.classList.toggle("warn", !summary.solvent);
  label.textContent = summary.solvent ? "Vault 100% Solvent" : "Accounting Mismatch";

  document.getElementById("sandbox-controls").classList.toggle("hidden", state.mode !== "sandbox");
  document.getElementById("live-controls").classList.toggle("hidden", state.mode !== "live");

  if (state.mode === "sandbox") {
    const p = activePersona();
    const bal = sandbox.balances.get(p.address) || 0n;
    document.getElementById("persona-balance").textContent = formatGNOT(bal);
    document.getElementById("sandbox-height").textContent = `#${sandbox.height.toLocaleString()}`;
  }

  document.getElementById("kpi-tvl").textContent = formatGNOT(summary.escrowedUgnot);
  document.getElementById("kpi-vault-sub").textContent = `Vault: ${formatGNOT(summary.vaultUgnot)}`;
  document.getElementById("kpi-released").textContent = formatGNOT(summary.releasedUgnot);
  document.getElementById("kpi-quests").textContent = `${summary.questsActive} / ${summary.questsOpen}`;
  document.getElementById("kpi-completed-sub").textContent = `${summary.questsCompleted} completed`;
  document.getElementById("kpi-builders").textContent = String(summary.buildersTotal);
}

function renderQuestsTable() {
  const tbody = document.getElementById("quests-tbody");
  const all = getQuestsList();
  const term = state.search.trim().toLowerCase();
  const filtered = all.filter((q) => {
    if (state.statusFilter && q.status !== state.statusFilter) return false;
    if (state.categoryFilter && q.category !== state.categoryFilter) return false;
    if (term) {
      const hay = `${q.id} ${q.title} ${q.patron} ${q.builder} ${q.category}`.toLowerCase();
      if (!hay.includes(term)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:24px; color:var(--ink-secondary);">No quests match the current filter. Switch to Create Quest to lock native ugnot into a new milestone contract.</td></tr>`;
    renderQuestDetail(null);
    return;
  }

  let selected = filtered.find((q) => q.id === state.selectedQuestId);
  if (!selected) {
    selected = filtered[0];
    state.selectedQuestId = selected.id;
  }

  tbody.innerHTML = filtered
    .map((q) => {
      const settled = q.milestones.filter((m) => m.status === "Paid" || m.status === "Resolved").length;
      const cls = q.id === selected.id ? "selected" : "";
      return `
        <tr class="${cls}" data-quest-id="${q.id}">
          <td class="mono num">#${q.id}</td>
          <td><strong>${esc(q.title)}</strong></td>
          <td><span class="mono">${esc(q.category)}</span></td>
          <td><span class="${badgeClass(q.status)}">${esc(q.status)}</span></td>
          <td class="right num">${esc(formatGNOT(q.totalFundedUgnot))}</td>
          <td class="right num">${esc(formatGNOT(q.remainingEscrowUgnot))}</td>
          <td class="right num">${settled}/${q.milestones.length}</td>
          <td class="mono">${esc(shortAddr(q.builder))}</td>
        </tr>
      `;
    })
    .join("");

  tbody.querySelectorAll("tr[data-quest-id]").forEach((tr) => {
    tr.addEventListener("click", () => {
      state.selectedQuestId = Number(tr.dataset.questId);
      renderQuestsTable();
    });
  });

  renderQuestDetail(selected);
}

function renderQuestDetail(q) {
  const container = document.getElementById("quest-detail-panel");
  if (!q) {
    container.innerHTML = `<div style="color:var(--ink-secondary);">Select a quest above to inspect milestones, proofs, and on-chain escrow actions.</div>`;
    return;
  }

  const persona = activePersona();
  const isSandbox = state.mode === "sandbox";
  const currentHeight = isSandbox ? sandbox.height : state.liveStatus?.height || 0;

  const timelineHtml = q.milestones
    .map((m) => {
      const cls = `milestone-step is-${m.status.toLowerCase()}`;
      const canTimeout = m.status === "Submitted" && currentHeight >= m.submittedHeight + q.reviewWindowBlocks;
      let actionsHtml = "";

      if (m.status === "Pending" && q.status === "Active") {
        actionsHtml = `
          <button class="btn btn-sm btn-primary" data-ms-action="toggle-submit" data-idx="${m.index}">Submit Proof</button>
          <div class="action-inline hidden" id="submit-box-${m.index}">
            <input class="input" id="proof-url-${m.index}" placeholder="https://github.com/... or ipfs://..." value="https://github.com/webinstudio/hearthescrow/pull/${m.index + 3}" />
            <input class="input mono" id="proof-commit-${m.index}" placeholder="Commit SHA (optional)" value="c0ffee${m.index + 1}" />
            <button class="btn btn-sm btn-primary" data-ms-action="do-submit" data-idx="${m.index}">Confirm SubmitMilestone</button>
          </div>
        `;
      } else if (m.status === "Submitted") {
        const blocksLeft = Math.max(0, m.submittedHeight + q.reviewWindowBlocks - currentHeight);
        actionsHtml = `
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button class="btn btn-sm btn-primary" data-ms-action="approve" data-idx="${m.index}">Approve &amp; Pay</button>
            <button class="btn btn-sm btn-danger" data-ms-action="toggle-dispute" data-idx="${m.index}">Open Dispute</button>
            <button class="btn btn-sm" data-ms-action="timeout" data-idx="${m.index}" ${canTimeout || !isSandbox ? "" : `title="Unlocks in ${blocksLeft} blocks"`}>
              Timeout Claim ${blocksLeft > 0 ? `(${blocksLeft} blk)` : "(Ready)"}
            </button>
          </div>
          <div class="action-inline hidden" id="dispute-box-${m.index}">
            <input class="input" id="dispute-reason-${m.index}" placeholder="Objective reason for arbiter review..." />
            <button class="btn btn-sm btn-danger" data-ms-action="do-dispute" data-idx="${m.index}">Escalate to Arbiter</button>
          </div>
        `;
      } else if (m.status === "Disputed") {
        const preview = splitDispute(m.escrowUgnot, 6500, q.arbiterFeeBps);
        actionsHtml = `
          <div style="font-size:0.78rem; color:var(--danger-ink);">Dispute: ${esc(m.disputeReason)}</div>
          <div class="action-inline">
            <label style="font-size:0.75rem; font-weight:600;">Builder Share: <span id="split-val-${m.index}" class="num">6500 bps (65%)</span></label>
            <input type="range" min="0" max="10000" step="500" value="6500" id="split-range-${m.index}" />
            <div style="font-size:0.75rem; color:var(--ink-secondary);" id="split-preview-${m.index}" class="num">
              Builder: ${esc(formatGNOT(preview.builderAmt))} · Refund: ${esc(formatGNOT(preview.patronRefund))} · Arbiter: ${esc(formatGNOT(preview.arbiterAmt))}
            </div>
            <input class="input" id="ruling-input-${m.index}" value="Verified partial deliverable; split settled deterministically." />
            <button class="btn btn-sm btn-primary" data-ms-action="do-resolve" data-idx="${m.index}">Execute Arbiter Ruling</button>
          </div>
        `;
      } else if (m.status === "Paid") {
        actionsHtml = `<div style="font-size:0.78rem; color:var(--ok-ink);" class="num">Settled ${esc(formatGNOT(m.builderPaidUgnot))} at #${m.settledHeight}</div>`;
      } else if (m.status === "Resolved") {
        actionsHtml = `<div style="font-size:0.78rem; color:var(--ok-ink);" class="num">Ruled: B ${esc(formatGNOT(m.builderPaidUgnot))} / Ref ${esc(formatGNOT(m.patronRefundedUgnot))}</div>`;
      } else if (m.status === "Refunded") {
        actionsHtml = `<div style="font-size:0.78rem; color:var(--neutral-ink);">Pro-rata refunded to sponsors</div>`;
      }

      const proofMeta = m.proofUrl
        ? `<div style="font-size:0.76rem; word-break:break-all;">Proof: <span class="mono">${esc(m.proofUrl)}</span> ${m.commitHash ? `<code>${esc(m.commitHash)}</code>` : ""}</div>`
        : "";

      return `
        <div class="${cls}">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <strong style="font-size:0.875rem;">M${m.index + 1}. ${esc(m.title)}</strong>
            <span class="${badgeClass(m.status)}">${esc(m.status)}</span>
          </div>
          <div class="num" style="font-size:0.875rem; font-weight:700;">${esc(formatGNOT(m.escrowUgnot))} <span style="font-weight:400; color:var(--ink-secondary);">(${m.bps} bps)</span></div>
          ${proofMeta}
          ${actionsHtml}
        </div>
      `;
    })
    .join("");

  const applicantsHtml =
    q.applications && q.applications.length > 0
      ? `
        <div style="margin-top:14px;">
          <h3 style="margin:0 0 8px; font-size:0.875rem;">Builder Applications (${q.applications.length})</h3>
          <div class="table-wrap">
            <table class="ledger-table">
              <thead><tr><th>Builder</th><th>Pitch</th><th>Action</th></tr></thead>
              <tbody>
                ${q.applications
                  .map(
                    (a) => `
                  <tr>
                    <td class="mono">${esc(shortAddr(a.builder))}</td>
                    <td>${esc(a.pitch)}</td>
                    <td>
                      ${
                        q.status === "Open"
                          ? `<button class="btn btn-sm btn-primary" data-quest-action="assign" data-builder="${esc(a.builder)}">Assign Builder</button>`
                          : "—"
                      }
                    </td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      `
      : "";

  const sponsorsHtml =
    q.contributors && q.contributors.length > 0
      ? `<div style="margin-top:10px; font-size:0.8125rem; color:var(--ink-secondary);">
          <strong>Funding Sponsors (pro-rata refund protected):</strong>
          ${q.contributors.map((c) => `<span class="mono">${esc(shortAddr(c.sponsor))}</span> (${esc(formatGNOT(c.amountUgnot))})`).join(" · ")}
        </div>`
      : "";

  container.innerHTML = `
    <div class="panel-header">
      <div>
        <h2 class="panel-title">Quest #${q.id} — ${esc(q.title)}</h2>
        <div style="font-size:0.85rem; color:var(--ink-secondary); margin-top:3px;">${esc(q.summary || "No summary provided.")}</div>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        <span class="${badgeClass(q.status)}">${esc(q.status)}</span>
        ${
          q.status === "Open" || q.status === "Active"
            ? `<button class="btn btn-sm" data-quest-action="topup">+ Co-Sponsor 2 GNOT</button>`
            : ""
        }
        ${
          q.status === "Open"
            ? `<button class="btn btn-sm" data-quest-action="apply">Apply as Builder</button>
               <button class="btn btn-sm btn-danger" data-quest-action="cancel">Cancel Open Quest</button>`
            : ""
        }
        ${
          q.status === "Open" || q.status === "Active"
            ? `<button class="btn btn-sm" data-quest-action="reclaim">Reclaim Expired</button>`
            : ""
        }
      </div>
    </div>

    <div class="meta-grid">
      <div>
        <div class="meta-item-label">Patron</div>
        <div class="meta-item-val mono">${esc(shortAddr(q.patron))}</div>
      </div>
      <div>
        <div class="meta-item-label">Assigned Builder</div>
        <div class="meta-item-val mono">${esc(shortAddr(q.builder))}</div>
      </div>
      <div>
        <div class="meta-item-label">Independent Arbiter (${q.arbiterFeeBps} bps dispute fee)</div>
        <div class="meta-item-val mono">${esc(shortAddr(q.arbiter))}</div>
      </div>
      <div>
        <div class="meta-item-label">Total Funded / Locked</div>
        <div class="meta-item-val num">${esc(formatGNOT(q.totalFundedUgnot))} / ${esc(formatGNOT(q.remainingEscrowUgnot))}</div>
      </div>
      <div>
        <div class="meta-item-label">Anti-Ghosting Review Window</div>
        <div class="meta-item-val num">${q.reviewWindowBlocks} blocks</div>
      </div>
      <div>
        <div class="meta-item-label">Quest Deadline Block</div>
        <div class="meta-item-val num">#${q.deadlineHeight.toLocaleString()}</div>
      </div>
    </div>

    ${sponsorsHtml}

    <h3 style="margin:14px 0 4px; font-size:0.9rem;">Milestone Escrow Schedule</h3>
    <div class="timeline-track">${timelineHtml}</div>

    ${applicantsHtml}

    <div id="detail-cli-wrap" class="hidden" style="margin-top:14px;">
      <div style="font-size:0.78rem; font-weight:600; color:var(--ink-secondary); margin-bottom:6px;">Generated Onyx Testnet gnokey Command</div>
      <pre class="code-block" id="detail-cli-code"></pre>
    </div>

    ${
      isSandbox
        ? `<div style="margin-top:12px; font-size:0.78rem; color:var(--ink-muted);">
             Acting as <strong>${esc(persona.label)}</strong> (<span class="mono">${esc(shortAddr(persona.address))}</span>). Switch personas in the left rail to test Patron, Builder, Co-Sponsor, and Arbiter permissions.
           </div>`
        : ""
    }
  `;

  bindDetailListeners(container, q);
}

function showDetailCLI(cmd) {
  const wrap = document.getElementById("detail-cli-wrap");
  const code = document.getElementById("detail-cli-code");
  if (!wrap || !code) return;
  wrap.classList.remove("hidden");
  code.textContent = cmd;
}

async function executeOrShowLiveTx(fn, args, sendUgnot = 0n, sandboxRunner) {
  if (state.mode === "sandbox") {
    try {
      sandboxRunner();
      renderAll();
    } catch (err) {
      showFeedback(err.message, false);
    }
    return;
  }
  const cmd = buildGnokeyCommand({ realmPath: state.liveRealmPath, fn, args, sendUgnot });
  showDetailCLI(cmd);
  if (typeof window !== "undefined" && window.adena) {
    try {
      await sendViaAdena({ realmPath: state.liveRealmPath, fn, args, sendUgnot });
      showFeedback(`Broadcasted ${fn} via Adena wallet!`, true);
      await syncLiveOnyx();
    } catch (err) {
      showFeedback(`Adena error: ${err.message}. Ready-to-run gnokey command generated below.`, false);
    }
  } else {
    showFeedback(`Generated Onyx Testnet gnokey command for ${fn} below (install Adena for 1-click browser signing).`, true);
  }
}

function bindDetailListeners(container, q) {
  const actor = activePersona().address;

  container.querySelectorAll("input[type='range'][id^='split-range-']").forEach((slider) => {
    const idx = Number(slider.id.replace("split-range-", ""));
    const m = q.milestones[idx];
    slider.addEventListener("input", () => {
      const bps = Number(slider.value);
      const valEl = document.getElementById(`split-val-${idx}`);
      const prevEl = document.getElementById(`split-preview-${idx}`);
      const res = splitDispute(m.escrowUgnot, bps, q.arbiterFeeBps);
      valEl.textContent = `${bps} bps (${(bps / 100).toFixed(0)}%)`;
      prevEl.textContent = `Builder: ${formatGNOT(res.builderAmt)} · Refund: ${formatGNOT(res.patronRefund)} · Arbiter: ${formatGNOT(res.arbiterAmt)}`;
    });
  });

  container.querySelectorAll("[data-quest-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.dataset.questAction;
      if (action === "topup") {
        executeOrShowLiveTx("TopUpQuest", [q.id], 2_000_000n, () => {
          sandbox.topUpQuest(actor, q.id, 2_000_000n);
          showFeedback(`Co-sponsored Quest #${q.id} with +2.00 GNOT (proportionally allocated to open milestones).`, true);
        });
      } else if (action === "apply") {
        executeOrShowLiveTx(
          "ApplyForQuest",
          [q.id, "Ready to ship with 100% Gno test coverage.", "https://github.com/webinstudio/hearthescrow"],
          0n,
          () => {
            sandbox.applyForQuest(actor, q.id, "Ready to ship with 100% Gno test coverage.", "https://github.com/webinstudio/hearthescrow");
            showFeedback(`Application submitted for Quest #${q.id}. Switch to Patron to assign.`, true);
          }
        );
      } else if (action === "assign") {
        const bAddr = btn.dataset.builder;
        executeOrShowLiveTx("AssignBuilder", [q.id, bAddr], 0n, () => {
          sandbox.assignBuilder(actor, q.id, bAddr);
          showFeedback(`Assigned ${shortAddr(bAddr)} to Quest #${q.id}. Quest is now Active.`, true);
        });
      } else if (action === "cancel") {
        executeOrShowLiveTx("CancelOpenQuest", [q.id], 0n, () => {
          sandbox.cancelOpenQuest(actor, q.id);
          showFeedback(`Quest #${q.id} cancelled; 100% of escrowed funds refunded pro-rata to sponsors.`, true);
        });
      } else if (action === "reclaim") {
        executeOrShowLiveTx("ReclaimExpiredQuest", [q.id], 0n, () => {
          const refunded = sandbox.reclaimExpiredQuest(actor, q.id);
          showFeedback(`Reclaimed ${formatGNOT(refunded)} from expired Pending milestones.`, true);
        });
      }
    });
  });

  container.querySelectorAll("[data-ms-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.dataset.msAction;
      const idx = Number(btn.dataset.idx);
      if (action === "toggle-submit") {
        document.getElementById(`submit-box-${idx}`)?.classList.toggle("hidden");
      } else if (action === "toggle-dispute") {
        document.getElementById(`dispute-box-${idx}`)?.classList.toggle("hidden");
      } else if (action === "do-submit") {
        const url = document.getElementById(`proof-url-${idx}`).value.trim();
        const sha = document.getElementById(`proof-commit-${idx}`).value.trim();
        executeOrShowLiveTx("SubmitMilestone", [q.id, idx, url, sha, "Deliverable submitted"], 0n, () => {
          sandbox.submitMilestone(actor, q.id, idx, url, sha, "Deliverable submitted");
          showFeedback(`Milestone #${idx + 1} proof submitted on-chain. Review window started.`, true);
        });
      } else if (action === "approve") {
        executeOrShowLiveTx("ApproveMilestone", [q.id, idx], 0n, () => {
          const paid = sandbox.approveMilestone(actor, q.id, idx);
          showFeedback(`Milestone #${idx + 1} approved! Released ${formatGNOT(paid)} directly to builder (+100 Guild XP).`, true);
        });
      } else if (action === "timeout") {
        executeOrShowLiveTx("ClaimTimeoutPayout", [q.id, idx], 0n, () => {
          const paid = sandbox.claimTimeoutPayout(actor, q.id, idx);
          showFeedback(`Anti-ghosting timeout payout claimed! Released ${formatGNOT(paid)} to builder.`, true);
        });
      } else if (action === "do-dispute") {
        const reason = document.getElementById(`dispute-reason-${idx}`).value.trim();
        executeOrShowLiveTx("OpenDispute", [q.id, idx, reason], 0n, () => {
          sandbox.openDispute(actor, q.id, idx, reason);
          showFeedback(`Dispute opened on Milestone #${idx + 1}. Timeout payout frozen pending Arbiter ruling.`, true);
        });
      } else if (action === "do-resolve") {
        const bps = Number(document.getElementById(`split-range-${idx}`).value);
        const ruling = document.getElementById(`ruling-input-${idx}`).value.trim();
        executeOrShowLiveTx("ResolveDispute", [q.id, idx, bps, ruling], 0n, () => {
          const r = sandbox.resolveDispute(actor, q.id, idx, bps, ruling);
          showFeedback(
            `Arbiter ruling settled: Builder ${formatGNOT(r.builderAmt)}, Sponsors ${formatGNOT(r.patronRefund)}, Arbiter ${formatGNOT(r.arbiterAmt)}.`,
            true
          );
        });
      }
    });
  });
}

// ---------- Create Quest Milestone Builder ----------

function renderMilestoneBuilder() {
  const list = document.getElementById("ms-builder-list");
  const depGnot = parseFloat(document.getElementById("cq-deposit").value || "0");
  const depUgnot = depGnot > 0 ? BigInt(Math.round(depGnot * 1_000_000)) : 0n;

  const sumBps = state.builderRows.reduce((a, r) => a + Number(r.bps || 0), 0);
  const badge = document.getElementById("bps-sum-badge");
  badge.textContent = `Sum: ${sumBps} / 10000 bps`;
  badge.className = `badge num ${sumBps === 10000 ? "badge-solvent" : "badge-disputed"}`;

  let previews = null;
  if (sumBps === 10000 && depUgnot >= 1000n) {
    try {
      previews = splitByBps(depUgnot, state.builderRows.map((r) => r.bps));
    } catch {
      previews = null;
    }
  }

  list.innerHTML = state.builderRows
    .map(
      (row, i) => `
      <div class="ms-builder-row">
        <input class="input" data-ms-title="${i}" value="${esc(row.title)}" placeholder="Milestone ${i + 1} title" required />
        <input class="input num" type="number" min="1" max="10000" data-ms-bps="${i}" value="${row.bps}" required />
        <div class="num" style="font-size:0.8125rem; color:var(--ink-secondary); text-align:right;">
          ${previews ? esc(formatGNOT(previews[i])) : "—"}
        </div>
        <button type="button" class="btn btn-sm" data-ms-del="${i}" ${state.builderRows.length <= 1 ? "disabled" : ""} aria-label="Remove">×</button>
      </div>
    `
    )
    .join("");

  list.querySelectorAll("[data-ms-title]").forEach((inp) => {
    inp.addEventListener("input", () => {
      state.builderRows[Number(inp.dataset.msTitle)].title = inp.value;
    });
  });
  list.querySelectorAll("[data-ms-bps]").forEach((inp) => {
    inp.addEventListener("input", () => {
      state.builderRows[Number(inp.dataset.msBps)].bps = Number(inp.value || 0);
      renderMilestoneBuilder();
    });
  });
  list.querySelectorAll("[data-ms-del]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.builderRows.length > 1) {
        state.builderRows.splice(Number(btn.dataset.msDel), 1);
        renderMilestoneBuilder();
      }
    });
  });
}

// ---------- Leaderboard & Builder Passport ----------

function renderLeaderboardView() {
  const list = getLeaderboardList();
  const tbody = document.getElementById("leaderboard-tbody");

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:24px; color:var(--ink-secondary);">No settled milestones yet. Approve a milestone in Quest Ledger to mint Guild XP.</td></tr>`;
    document.getElementById("builder-passport-panel").innerHTML = "";
    return;
  }

  let selected = list.find((b) => b.address === state.selectedBuilder) || list[0];
  state.selectedBuilder = selected.address;

  tbody.innerHTML = list
    .map(
      (b, i) => `
      <tr class="${b.address === selected.address ? "selected" : ""}" data-builder-addr="${esc(b.address)}">
        <td class="num"><strong>#${i + 1}</strong></td>
        <td class="mono">${esc(shortAddr(b.address))}</td>
        <td><span class="badge badge-completed">${esc(b.rank)}</span></td>
        <td class="right num"><strong>${b.xp}</strong></td>
        <td class="right num">${b.milestonesShipped}</td>
        <td class="right num">${b.questsCompleted}</td>
        <td class="right num">${b.disputesWon}/${b.disputesPartial}/${b.disputesLost}</td>
        <td class="right num"><strong>${esc(formatGNOT(b.earnedUgnot))}</strong></td>
      </tr>
    `
    )
    .join("");

  tbody.querySelectorAll("tr[data-builder-addr]").forEach((tr) => {
    tr.addEventListener("click", () => {
      state.selectedBuilder = tr.dataset.builderAddr;
      renderLeaderboardView();
    });
  });

  const passport = document.getElementById("builder-passport-panel");
  const proofsHtml =
    selected.proofs && selected.proofs.length > 0
      ? `
        <table class="ledger-table" style="margin-top:10px;">
          <thead><tr><th>Quest</th><th>Milestone</th><th>Proof / Commit</th><th class="right">Paid</th><th class="right">Block</th></tr></thead>
          <tbody>
            ${selected.proofs
              .map(
                (p) => `
              <tr>
                <td>#${p.questId} ${esc(p.questTitle)}</td>
                <td>${esc(p.milestoneTitle)}</td>
                <td class="mono">${esc(p.proofUrl)} ${p.commitHash ? `(${esc(p.commitHash)})` : ""}</td>
                <td class="right num">${esc(formatGNOT(p.paidUgnot))}</td>
                <td class="right num">#${p.settledHeight}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      `
      : `<div style="color:var(--ink-secondary); font-size:0.85rem;">Proof receipts are indexed in real-time on-chain via <span class="mono">VerifyMilestoneProof(questID, idx)</span>.</div>`;

  passport.innerHTML = `
    <div class="panel-header">
      <div>
        <h2 class="panel-title">Builder Guild Passport — ${esc(selected.rank)}</h2>
        <div class="mono" style="color:var(--ink-secondary); margin-top:2px;">${esc(selected.address)}</div>
      </div>
      <span class="badge badge-solvent num">${selected.xp} Verified XP</span>
    </div>
    ${proofsHtml}
  `;
}

// ---------- Audit & GnoWeb Inspector ----------

function renderAuditView() {
  const s = getSummaryData();
  const auditPanel = document.getElementById("audit-summary-panel");
  auditPanel.innerHTML = `
    <div class="panel-header">
      <h2 class="panel-title">On-Chain Conservation &amp; Solvency Proof</h2>
      <span class="badge ${s.solvent ? "badge-solvent" : "badge-disputed"}">
        ${s.solvent ? "INVARIANT VERIFIED: 100% BACKED" : "MISMATCH DETECTED"}
      </span>
    </div>
    <div class="meta-grid">
      <div>
        <div class="meta-item-label">Vault Address</div>
        <div class="meta-item-val mono">${esc(s.vaultAddress)}</div>
      </div>
      <div>
        <div class="meta-item-label">Bank Balance (ugnot)</div>
        <div class="meta-item-val num">${esc(formatGNOT(s.vaultUgnot))} (${s.vaultUgnot.toString()} ugnot)</div>
      </div>
      <div>
        <div class="meta-item-label">Accounted Active Escrows</div>
        <div class="meta-item-val num">${esc(formatGNOT(s.escrowedUgnot))} (${s.escrowedUgnot.toString()} ugnot)</div>
      </div>
      <div>
        <div class="meta-item-label">Cumulative Released</div>
        <div class="meta-item-val num">${esc(formatGNOT(s.releasedUgnot))}</div>
      </div>
      <div>
        <div class="meta-item-label">Cumulative Pro-Rata Refunds</div>
        <div class="meta-item-val num">${esc(formatGNOT(s.refundedUgnot))}</div>
      </div>
      <div>
        <div class="meta-item-label">Arbiter Dispute Fees Paid</div>
        <div class="meta-item-val num">${esc(formatGNOT(s.arbiterFeesUgnot))}</div>
      </div>
    </div>
  `;

  const path = document.getElementById("render-path-input").value.trim();
  const previewEl = document.getElementById("gnoweb-render-preview");
  if (state.mode === "sandbox") {
    previewEl.textContent = sandbox.renderGnoWebMarkdown(path);
  } else {
    previewEl.textContent = state.liveRenderText || "Click 'Sync Onyx Testnet' to query live vm/qrender output.";
  }

  const eventEl = document.getElementById("event-log-list");
  if (state.mode === "sandbox") {
    eventEl.innerHTML = sandbox.events
      .map(
        (ev) => `
        <div class="event-row">
          <span class="mono num" style="color:var(--ink-muted);">#${ev.height}</span>
          <span class="badge badge-active">${esc(ev.type)}</span>
          <span>${esc(ev.detail)}</span>
        </div>
      `
      )
      .join("");
  } else {
    eventEl.innerHTML = `<div style="color:var(--ink-secondary); font-size:0.85rem;">Live chain events are emitted via <span class="mono">chain.Emit(...)</span> and indexed on GnoScan for <span class="mono">${esc(state.liveRealmPath)}</span>.</div>`;
  }
}

function renderAll() {
  document.querySelectorAll(".view-section").forEach((sec) => {
    sec.classList.toggle("hidden", sec.id !== `view-${state.view}`);
  });
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === state.view);
  });
  document.querySelectorAll(".mode-tab").forEach((tab) => {
    const active = tab.dataset.mode === state.mode;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });

  renderTopAndRail();
  if (state.view === "quests") renderQuestsTable();
  if (state.view === "create") renderMilestoneBuilder();
  if (state.view === "leaderboard") renderLeaderboardView();
  if (state.view === "audit") renderAuditView();
}

// ---------- Initialization ----------

function init() {
  const personaSel = document.getElementById("persona-select");
  personaSel.innerHTML = DEMO_PERSONAS.map(
    (p, idx) => `<option value="${idx}">${esc(p.label)}</option>`
  ).join("");
  personaSel.addEventListener("change", () => {
    state.personaIndex = Number(personaSel.value);
    renderAll();
  });

  document.getElementById("cq-arbiter").value = DEMO_PERSONAS[3].address;

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.view = btn.dataset.view;
      renderAll();
    });
  });

  document.getElementById("btn-top-create").addEventListener("click", () => {
    state.view = "create";
    renderAll();
  });

  document.querySelectorAll(".mode-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      state.mode = tab.dataset.mode;
      clearFeedback();
      renderAll();
      if (state.mode === "live" && !state.liveStatus) {
        syncLiveOnyx();
      }
    });
  });

  document.getElementById("feedback-close").addEventListener("click", clearFeedback);

  document.getElementById("btn-skip-25").addEventListener("click", () => {
    sandbox.advanceBlocks(25);
    showFeedback(`Advanced chain height by +25 blocks to #${sandbox.height.toLocaleString()}.`, true);
    renderAll();
  });

  document.getElementById("btn-skip-500").addEventListener("click", () => {
    sandbox.advanceBlocks(500);
    showFeedback(`Advanced chain height by +500 blocks to #${sandbox.height.toLocaleString()}.`, true);
    renderAll();
  });

  document.getElementById("btn-reset-sandbox").addEventListener("click", () => {
    sandbox.reset();
    state.selectedQuestId = 1;
    showFeedback("Sandbox reset to initial seeded Gnome Tavern quests.", true);
    renderAll();
  });

  document.getElementById("btn-sync-onyx").addEventListener("click", syncLiveOnyx);

  document.getElementById("btn-connect-adena").addEventListener("click", async () => {
    if (!window.adena) {
      showFeedback("Adena browser extension not found. Use generated gnokey CLI commands or Interactive Sandbox.", false);
      return;
    }
    try {
      await window.adena.AddEstablish("HearthEscrow (WebinStudio)");
      const acct = await window.adena.GetAccount();
      showFeedback(`Connected Adena wallet: ${acct?.data?.address || "ready"}`, true);
    } catch (err) {
      showFeedback(`Adena connection failed: ${err.message}`, false);
    }
  });

  document.getElementById("search-input").addEventListener("input", (e) => {
    state.search = e.target.value;
    renderQuestsTable();
  });
  document.getElementById("status-filter").addEventListener("change", (e) => {
    state.statusFilter = e.target.value;
    renderQuestsTable();
  });
  document.getElementById("category-filter").addEventListener("change", (e) => {
    state.categoryFilter = e.target.value;
    renderQuestsTable();
  });

  document.getElementById("cq-deposit").addEventListener("input", renderMilestoneBuilder);
  document.getElementById("btn-add-ms").addEventListener("click", () => {
    if (state.builderRows.length >= 8) {
      showFeedback("Maximum 8 milestones per quest.", false);
      return;
    }
    state.builderRows.push({ title: `Milestone ${state.builderRows.length + 1}`, bps: 0 });
    renderMilestoneBuilder();
  });

  function collectCreateForm() {
    const title = document.getElementById("cq-title").value.trim();
    const summary = document.getElementById("cq-summary").value.trim();
    const category = document.getElementById("cq-category").value;
    const depositGnot = parseFloat(document.getElementById("cq-deposit").value || "0");
    const depositUgnot = BigInt(Math.round(depositGnot * 1_000_000));
    const arbiter = document.getElementById("cq-arbiter").value.trim();
    const preassignedBuilder = document.getElementById("cq-builder").value.trim();
    const arbiterFeeBps = Number(document.getElementById("cq-arbiter-fee").value || 0);
    const reviewWindowBlocks = Number(document.getElementById("cq-window").value || 100);
    const milestoneTitles = state.builderRows.map((r) => r.title.trim());
    const milestoneBps = state.builderRows.map((r) => Number(r.bps));
    return {
      title,
      summary,
      category,
      depositUgnot,
      arbiter,
      preassignedBuilder,
      arbiterFeeBps,
      reviewWindowBlocks,
      durationBlocks: 5000,
      milestoneTitles,
      milestoneBps,
    };
  }

  document.getElementById("btn-preview-cli").addEventListener("click", () => {
    const d = collectCreateForm();
    const cmd = buildGnokeyCommand({
      realmPath: state.liveRealmPath,
      fn: "CreateQuest",
      args: [
        d.title || "My Quest",
        d.summary,
        d.category,
        d.arbiter,
        d.preassignedBuilder,
        d.milestoneTitles.join(","),
        d.milestoneBps.join(","),
        d.arbiterFeeBps,
        d.reviewWindowBlocks,
        d.durationBlocks,
      ],
      sendUgnot: d.depositUgnot,
    });
    const out = document.getElementById("create-cli-output");
    out.classList.remove("hidden");
    out.textContent = cmd;
  });

  document.getElementById("create-quest-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = collectCreateForm();
    const args = [
      d.title,
      d.summary,
      d.category,
      d.arbiter,
      d.preassignedBuilder,
      d.milestoneTitles.join(","),
      d.milestoneBps.join(","),
      d.arbiterFeeBps,
      d.reviewWindowBlocks,
      d.durationBlocks,
    ];
    if (state.mode === "sandbox") {
      try {
        const qid = sandbox.createQuest(activePersona().address, d);
        state.selectedQuestId = qid;
        state.view = "quests";
        showFeedback(`Quest #${qid} created and locked ${formatGNOT(d.depositUgnot)} into HearthEscrow vault.`, true);
        renderAll();
      } catch (err) {
        showFeedback(err.message, false);
      }
    } else {
      const cmd = buildGnokeyCommand({ realmPath: state.liveRealmPath, fn: "CreateQuest", args, sendUgnot: d.depositUgnot });
      const out = document.getElementById("create-cli-output");
      out.classList.remove("hidden");
      out.textContent = cmd;
      if (window.adena) {
        try {
          await sendViaAdena({ realmPath: state.liveRealmPath, fn: "CreateQuest", args, sendUgnot: d.depositUgnot });
          showFeedback("Quest broadcasted via Adena!", true);
          await syncLiveOnyx();
        } catch (err) {
          showFeedback(`Adena error: ${err.message}. Ready gnokey CLI command shown below.`, false);
        }
      } else {
        showFeedback("Generated live Onyx gnokey CLI command below.", true);
      }
    }
  });

  document.getElementById("btn-fetch-render").addEventListener("click", async () => {
    const path = document.getElementById("render-path-input").value.trim();
    if (state.mode === "sandbox") {
      document.getElementById("gnoweb-render-preview").textContent = sandbox.renderGnoWebMarkdown(path);
    } else {
      try {
        const md = await queryRealmRender(state.liveRealmPath, path);
        state.liveRenderText = md;
        document.getElementById("gnoweb-render-preview").textContent = md;
      } catch (err) {
        document.getElementById("gnoweb-render-preview").textContent = `RPC Render error: ${err.message}`;
      }
    }
  });

  renderAll();
}

init();

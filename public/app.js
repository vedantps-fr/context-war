import { SAMPLE_CASES } from "/sampleCasesClient.js";

let activeCase = structuredClone(SAMPLE_CASES[0]);
let lastResult = null;

const el = (id) => document.getElementById(id);

function initTabs() {
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
      btn.classList.add("active");
      el(`tab-${btn.dataset.tab}`).classList.add("active");
    });
  });
}

function renderCasePills() {
  const container = el("caseSelector");
  container.innerHTML = "";
  SAMPLE_CASES.forEach((c) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `case-pill ${c.id === activeCase.id ? "active" : ""}`;
    btn.textContent = c.label;
    btn.addEventListener("click", () => {
      activeCase = structuredClone(c);
      el("questionInput").value = activeCase.question;
      el("customJsonInput").value = JSON.stringify(
        { caseId: activeCase.id, question: activeCase.question, documents: activeCase.documents },
        null,
        2
      );
      renderCasePills();
      runEvaluation();
    });
    container.appendChild(btn);
  });
}

function computeKlymbScore(result, expectedDecision, expectedEvidence) {
  if (!result || !expectedDecision || !expectedEvidence?.length) return null;
  const decisionPts = result.decision === expectedDecision ? 40 : 0;
  const expectedSet = new Set(expectedEvidence);
  const matching = (result.evidence || []).filter((id) => expectedSet.has(id)).length;
  const denom = (result.evidence?.length || 0) + expectedEvidence.length;
  const evidencePts = denom > 0 ? (120 * matching) / denom : 0;
  return Math.round(decisionPts + evidencePts);
}

async function runEvaluation(customPayload = null) {
  const payload = customPayload || {
    caseId: activeCase.id,
    question: el("questionInput").value.trim(),
    documents: activeCase.documents
  };

  const res = await fetch("/api/context-war", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  lastResult = data;

  // Update KPIs
  el("kpiTotal").textContent = String(payload.documents.length);
  el("tabRecordCount").textContent = String(payload.documents.length);

  const verdictEl = el("kpiVerdict");
  verdictEl.textContent = (data.decision || "insufficient_info").toUpperCase();
  verdictEl.className = `kpi-value kpi-verdict ${
    data.decision === "eligible"
      ? "text-green"
      : data.decision === "ineligible"
      ? "text-rose"
      : "text-amber"
  }`;

  el("kpiEvidenceCount").textContent = `${(data.evidence || []).length} / 5`;
  el("kpiFiltered").textContent = String(
    Math.max(0, payload.documents.length - (data.evidence || []).length)
  );
  el("kpiLatency").textContent = `${data.latencyMs ?? 1} ms`;

  // Reasoning & Evidence Cards
  el("reasoningText").textContent = data.reasoning || "";
  const docMap = new Map(payload.documents.map((d) => [d.id, d.text]));
  const cardsEl = el("evidenceCards");
  cardsEl.innerHTML = "";

  const cardTone =
    data.decision === "ineligible"
      ? "ineligible"
      : data.decision === "insufficient_info"
      ? "insufficient"
      : "";

  (data.evidence || []).forEach((id) => {
    const card = document.createElement("div");
    card.className = `evidence-card ${cardTone}`;
    card.innerHTML = `<span class="doc-id">${escapeHtml(id)}</span><div class="doc-text">${escapeHtml(
      docMap.get(id) || "(Unknown document)"
    )}</div>`;
    cardsEl.appendChild(card);
  });

  // Discarded drafts/corrections
  const discardedEl = el("discardedList");
  discardedEl.innerHTML = "";
  if (!data.discardedDocs || data.discardedDocs.length === 0) {
    discardedEl.innerHTML = `<div class="discarded-item">No conflicting drafts or corrections triggered.</div>`;
  } else {
    data.discardedDocs.forEach((item) => {
      const div = document.createElement("div");
      div.className = "discarded-item";
      div.textContent = `${item.id}: ${item.reason}`;
      discardedEl.appendChild(div);
    });
  }

  // Raw JSON output (strict competition format + metadata)
  el("jsonOutput").textContent = JSON.stringify(
    {
      caseId: data.caseId,
      decision: data.decision,
      evidence: data.evidence
    },
    null,
    2
  );

  // Benchmark score
  if (!customPayload && activeCase.expectedDecision) {
    const score = computeKlymbScore(data, activeCase.expectedDecision, activeCase.expectedEvidence);
    el("scoreValue").textContent = `${score} / 100`;
    el("scoreSummary").textContent = `Expected: ${activeCase.expectedDecision} [${activeCase.expectedEvidence.join(", ")}]`;
  } else {
    el("scoreValue").textContent = "LIVE";
    el("scoreSummary").textContent = "Custom payload evaluated";
  }

  renderRecordsGrid(payload.documents, data);
}

function renderRecordsGrid(documents, result) {
  const query = (el("recordSearch").value || "").toLowerCase();
  const cited = new Set(result?.evidence || []);
  const discarded = new Set((result?.discardedDocs || []).map((d) => d.id));
  const grid = el("recordsGrid");
  grid.innerHTML = "";

  documents
    .filter((d) => !query || d.id.toLowerCase().includes(query) || d.text.toLowerCase().includes(query))
    .forEach((d) => {
      const tile = document.createElement("div");
      tile.className = `record-tile ${cited.has(d.id) ? "is-cited" : discarded.has(d.id) ? "is-discarded" : ""}`;
      tile.innerHTML = `<span class="doc-id">${escapeHtml(d.id)}</span><div class="doc-text">${escapeHtml(d.text)}</div>`;
      grid.appendChild(tile);
    });
}

function updateScoreSim() {
  const parse = (val) =>
    val
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  const expected = parse(el("simExpected").value);
  const submitted = parse(el("simSubmitted").value);
  const uniqueSubmitted = new Set(submitted);
  if (submitted.length === 0 || submitted.length > 5 || uniqueSubmitted.size !== submitted.length) {
    el("simScoreResult").textContent = "0 / 100 (Invalid)";
    return;
  }
  const expSet = new Set(expected);
  const match = submitted.filter((id) => expSet.has(id)).length;
  const pts = Math.round(40 + (120 * match) / (submitted.length + expected.length));
  el("simScoreResult").textContent = `${pts} / 100`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Event listeners
initTabs();
renderCasePills();

el("questionInput").value = activeCase.question;
el("customJsonInput").value = JSON.stringify(
  { caseId: activeCase.id, question: activeCase.question, documents: activeCase.documents },
  null,
  2
);

el("runEvalBtn").addEventListener("click", () => runEvaluation());
el("resetBtn").addEventListener("click", () => {
  activeCase = structuredClone(SAMPLE_CASES[0]);
  el("questionInput").value = activeCase.question;
  renderCasePills();
  runEvaluation();
});
el("recordSearch").addEventListener("input", () => {
  if (lastResult) renderRecordsGrid(activeCase.documents, lastResult);
});
el("copyJsonBtn").addEventListener("click", async () => {
  await navigator.clipboard.writeText(el("jsonOutput").textContent);
  el("copyJsonBtn").textContent = "Copied!";
  setTimeout(() => (el("copyJsonBtn").textContent = "Copy JSON"), 1200);
});
el("simExpected").addEventListener("input", updateScoreSim);
el("simSubmitted").addEventListener("input", updateScoreSim);
el("runCustomJsonBtn").addEventListener("click", async () => {
  try {
    const parsed = JSON.parse(el("customJsonInput").value);
    await runEvaluation(parsed);
    document.querySelector('[data-tab="evaluator"]').click();
  } catch (err) {
    alert("Invalid JSON: " + err.message);
  }
});

runEvaluation();

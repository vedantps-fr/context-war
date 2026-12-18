/**
 * Context War — Placement Eligibility & Minimal Evidence Engine
 *
 * Evaluates a placement question against up to ~30 records (policies, drafts,
 * student records, official corrections, and distractors) and returns:
 *   - decision: "eligible" | "ineligible" | "insufficient_info"
 *   - evidence: 1..5 distinct valid document IDs proving the decision
 */

const VALID_DECISIONS = new Set(["eligible", "ineligible", "insufficient_info"]);

const DRAFT_OR_UNOFFICIAL_RE =
  /\b(draft|proposed|tentative|unofficial|rumor|rumour|hearsay|unverified|superseded|preliminary|subject to change|whatsapp|informal|unconfirmed|archived|old policy|previous policy|obsolete)\b/i;

const FINAL_OR_OFFICIAL_RE =
  /\b(final|official|approved|enacted|confirmed|published|verified|registrar|placement office|placement cell|policy)\b/i;

const CORRECTION_RE =
  /\b(correction|corrected|erratum|amended|amendment|updated record|revision|revised|re-evaluated|revaluation|rectified|supersedes|replaces|retracted|update:)\b/i;

const STOP_WORDS = new Set([
  "does", "do", "is", "are", "can", "will", "would", "should", "for", "the",
  "a", "an", "in", "on", "at", "to", "of", "and", "or", "qualify", "eligible",
  "placement", "drive", "campus", "student", "students", "company", "role",
  "internship", "job", "sit", "apply", "whether", "this", "that", "with"
]);

/**
 * Normalize incoming documents array into { id, text, title, type, timestamp }.
 */
export function normalizeDocuments(rawDocs) {
  if (!Array.isArray(rawDocs)) return [];
  const seen = new Set();
  const normalized = [];
  rawDocs.forEach((doc, idx) => {
    if (typeof doc === "string") {
      const id = `D${idx + 1}`;
      if (!seen.has(id)) {
        seen.add(id);
        normalized.push({ id, text: doc, title: "", type: "", timestamp: idx });
      }
      return;
    }
    if (!doc || typeof doc !== "object") return;
    const id = String(doc.id ?? doc.doc_id ?? doc.record_id ?? `D${idx + 1}`).trim();
    const text = String(doc.text ?? doc.content ?? doc.body ?? doc.description ?? "").trim();
    if (!id || seen.has(id)) return;
    seen.add(id);
    normalized.push({
      id,
      text,
      title: String(doc.title ?? doc.heading ?? "").trim(),
      type: String(doc.type ?? doc.category ?? doc.status ?? "").trim(),
      timestamp: doc.timestamp ?? doc.date ?? idx
    });
  });
  return normalized;
}

/**
 * Classify authority of a document.
 */
function classifyAuthority(doc) {
  const combined = `${doc.type} ${doc.title} ${doc.text}`;
  const isCorrection = CORRECTION_RE.test(combined);
  const isDraft = !isCorrection && DRAFT_OR_UNOFFICIAL_RE.test(combined);
  const isOfficial = !isDraft && (FINAL_OR_OFFICIAL_RE.test(combined) || isCorrection);
  return {
    isDraft,
    isCorrection,
    isOfficial,
    authorityRank: isCorrection ? 3 : isOfficial ? 2 : isDraft ? 0 : 1
  };
}

/**
 * Extract likely student name and company/drive name from the question.
 */
function parseQuestionEntities(question, docs) {
  const q = String(question || "");
  // Look for capitalized words (not at sentence start unless also in docs)
  const capMatches = q.match(/\b[A-Z][a-zA-Z]{1,25}\b/g) || [];
  const candidates = capMatches.filter((w) => !STOP_WORDS.has(w.toLowerCase()));

  let studentName = null;
  let companyName = null;

  // Patterns: "Does <Name> qualify for <Company>"
  const qualifyMatch = q.match(
    /(?:does|is|can|will)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)\s+(?:qualify|eligible|sit|apply)\s+(?:for|to|in)\s+(?:the\s+)?([A-Z][a-zA-Z0-9_-]*)/i
  );
  if (qualifyMatch) {
    studentName = qualifyMatch[1].trim();
    companyName = qualifyMatch[2].trim();
  }

  // Fallback: match candidates against document frequency
  if (!studentName || !companyName) {
    for (const c of candidates) {
      const lower = c.toLowerCase();
      const inStudentDoc = docs.some(
        (d) =>
          d.text.toLowerCase().includes(lower) &&
          /\b(cgpa|gpa|backlog|arrear|attendance|branch|batch|student|roll|offer|disciplinary)\b/i.test(d.text)
      );
      const inPolicyDoc = docs.some(
        (d) =>
          d.text.toLowerCase().includes(lower) &&
          /\b(requires|minimum|criteria|drive|eligibility|policy|allows|must)\b/i.test(d.text)
      );
      if (inStudentDoc && !studentName) studentName = c;
      else if (inPolicyDoc && !companyName) companyName = c;
    }
  }

  return { studentName, companyName, candidates };
}

function matchesEntity(text, entity) {
  if (!entity) return false;
  const lower = text.toLowerCase();
  const parts = entity.toLowerCase().split(/\s+/).filter(Boolean);
  return parts.some((p) => p.length >= 2 && new RegExp(`\\b${escapeRegExp(p)}\\b`, "i").test(lower));
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Extract policy requirements from a document's text.
 */
function extractPolicyRules(text) {
  const rules = {};

  // Min CGPA: "CGPA >= 7.0", "minimum CGPA of 7.0", "requires 7.0 CGPA", "at least 7.5 CGPA", "7.0+ CGPA"
  const cgpaPatterns = [
    /cgpa\s*(?:>=|≥|of\s+at\s+least|at\s+least|minimum|min\.?)\s*(\d+(?:\.\d+)?)/i,
    /(?:minimum|min\.?|at\s+least|requires?)\s*(?:a\s+)?(?:cgpa|gpa)\s*(?:of\s*)?(\d+(?:\.\d+)?)/i,
    /(?:minimum|min\.?|at\s+least|requires?|need(?:s)?|must\s+have)\s*(?:a\s+)?(\d+(?:\.\d+)?)\+?\s*(?:cgpa|gpa)/i,
    /(\d+(?:\.\d+)?)\+\s*(?:cgpa|gpa)/i
  ];
  for (const re of cgpaPatterns) {
    const m = text.match(re);
    if (m) {
      rules.minCgpa = parseFloat(m[1]);
      break;
    }
  }

  // Max backlogs: "zero active backlogs", "0 backlogs", "no active backlogs", "at most 1 backlog"
  if (/\b(?:zero|no|0)\s+(?:active\s+|standing\s+|current\s+)?(?:backlogs?|arrears?)\b/i.test(text)) {
    rules.maxBacklogs = 0;
  } else {
    const blMatch = text.match(/(?:at\s+most|max(?:imum)?|<=|≤|up\s+to)\s*(\d+)\s+(?:active\s+)?(?:backlogs?|arrears?)/i);
    if (blMatch) {
      rules.maxBacklogs = parseInt(blMatch[1], 10);
    }
  }

  // Min attendance: "75% attendance", "attendance >= 75%", "requires ... and 80% attendance"
  const attMatch =
    text.match(/attendance\s*(?:>=|≥|of\s+at\s+least|at\s+least|minimum)\s*(\d+(?:\.\d+)?)\s*%/i) ||
    text.match(/(\d+(?:\.\d+)?)\s*%\s*attendance/i);
  if (attMatch) {
    rules.minAttendance = parseFloat(attMatch[1]);
  }

  // No prior offer
  if (/\b(?:no\s+prior\s+(?:full-?time\s+)?offers?|must\s+not\s+hold\s+(?:an\s+)?(?:existing|prior)\s+offer|unplaced\s+only|single\s+offer\s+policy)\b/i.test(text)) {
    rules.noPriorOffer = true;
  }

  // No disciplinary hold
  if (/\b(?:no\s+disciplinary|clean\s+disciplinary|good\s+standing|no\s+academic\s+hold)\b/i.test(text)) {
    rules.noDisciplinaryHold = true;
  }

  // Graduation year
  const gradMatch = text.match(/\b(?:batch\s+of\s+|graduating\s+(?:in\s+)?|class\s+of\s+)(20\d{2})\b/i);
  if (gradMatch) {
    rules.gradYear = parseInt(gradMatch[1], 10);
  }

  // Allowed branches
  const branchMatch = text.match(/\b(?:only\s+(?:for\s+)?|open\s+to\s+|eligible\s+branches?:?\s*)((?:CSE|CS|IT|ECE|EEE|ME|CE|AI|ML|DS)(?:\s*[,/&]\s*(?:CSE|CS|IT|ECE|EEE|ME|CE|AI|ML|DS))*)/i);
  if (branchMatch) {
    rules.allowedBranches = branchMatch[1]
      .split(/[,/&]+/)
      .map((b) => b.trim().toUpperCase())
      .filter(Boolean);
  }

  return rules;
}

/**
 * Extract student facts from a document's text.
 */
function extractStudentFacts(text) {
  const facts = {};

  // CGPA: "has 7.2 CGPA", "CGPA: 7.2", "CGPA of 7.2", "7.2 CGPA"
  const cgpaMatch =
    text.match(/(?:cgpa|gpa)\s*(?:is|of|:|=)?\s*(\d+(?:\.\d+)?)/i) ||
    text.match(/(\d+(?:\.\d+)?)\s*(?:cgpa|gpa)/i);
  if (cgpaMatch) {
    facts.cgpa = parseFloat(cgpaMatch[1]);
  }

  // Backlogs: "no active backlogs", "0 backlogs", "2 active backlogs", "1 backlog"
  if (/\b(?:no|zero|0)\s+(?:active\s+|standing\s+|current\s+)?(?:backlogs?|arrears?)\b/i.test(text)) {
    facts.activeBacklogs = 0;
  } else {
    const blMatch = text.match(/(\d+)\s+(?:active\s+|standing\s+|current\s+)?(?:backlogs?|arrears?)/i);
    if (blMatch) {
      facts.activeBacklogs = parseInt(blMatch[1], 10);
    } else if (/\bhas\s+(?:an?\s+)?active\s+backlog\b/i.test(text)) {
      facts.activeBacklogs = 1;
    }
  }

  // Attendance: "82% attendance", "attendance: 68%"
  const attMatch =
    text.match(/attendance\s*(?:is|of|:|=)?\s*(\d+(?:\.\d+)?)\s*%/i) ||
    text.match(/(\d+(?:\.\d+)?)\s*%\s*attendance/i);
  if (attMatch) {
    facts.attendance = parseFloat(attMatch[1]);
  }

  // Prior offer
  if (/\b(?:already\s+holds?\s+(?:an?\s+)?offer|accepted\s+(?:an?\s+)?offer|has\s+(?:a\s+)?prior\s+offer|placed\s+at)\b/i.test(text)) {
    facts.hasPriorOffer = true;
  } else if (/\b(?:no\s+prior\s+offers?|unplaced|0\s+offers?)\b/i.test(text)) {
    facts.hasPriorOffer = false;
  }

  // Disciplinary hold
  if (/\b(?:disciplinary\s+(?:hold|action|suspension)|barred\s+from\s+placement)\b/i.test(text)) {
    facts.hasDisciplinaryHold = true;
  } else if (/\b(?:no\s+disciplinary\s+(?:hold|action)|good\s+standing|cleared)\b/i.test(text)) {
    facts.hasDisciplinaryHold = false;
  }

  // Graduation year
  const gradMatch = text.match(/\b(?:batch\s+of\s+|graduating\s+(?:in\s+)?|class\s+of\s+)(20\d{2})\b/i);
  if (gradMatch) {
    facts.gradYear = parseInt(gradMatch[1], 10);
  }

  // Branch
  const branchMatch = text.match(/\b(?:branch|department|dept\.?|b\.?tech)\s*(?:is|:|in)?\s*(CSE|CS|IT|ECE|EEE|ME|CE|AI|ML|DS)\b/i);
  if (branchMatch) {
    facts.branch = branchMatch[1].toUpperCase();
  }

  return facts;
}

/**
 * Deterministic Context War evaluation engine.
 * Always returns { decision, evidence (1..5 valid IDs), reasoning, discardedDocs, details }.
 */
export function evaluateContextWar({ caseId = "case-1", question = "", documents = [] }) {
  const start = Date.now();
  const docs = normalizeDocuments(documents);
  const validIds = new Set(docs.map((d) => d.id));

  if (docs.length === 0) {
    return {
      caseId,
      decision: "insufficient_info",
      evidence: [],
      reasoning: "No records were provided to evaluate.",
      discardedDocs: [],
      latencyMs: Date.now() - start
    };
  }

  const { studentName, companyName } = parseQuestionEntities(question, docs);
  const annotated = docs.map((doc) => ({
    ...doc,
    auth: classifyAuthority(doc),
    mentionsStudent: matchesEntity(doc.text, studentName),
    mentionsCompany: matchesEntity(doc.text, companyName),
    policyRules: extractPolicyRules(doc.text),
    studentFacts: extractStudentFacts(doc.text)
  }));

  const discardedDocs = [];

  // 1. Identify policy documents relevant to the company (or general placement policy)
  const policyCandidates = annotated.filter(
    (d) =>
      Object.keys(d.policyRules).length > 0 &&
      (d.mentionsCompany || !companyName || /\b(placement\s+policy|general\s+eligibility|all\s+drives)\b/i.test(d.text))
  );

  // Separate drafts from non-draft policies
  const nonDraftPolicies = policyCandidates.filter((d) => !d.auth.isDraft);
  const draftPolicies = policyCandidates.filter((d) => d.auth.isDraft);

  for (const dp of draftPolicies) {
    if (nonDraftPolicies.length > 0) {
      discardedDocs.push({ id: dp.id, reason: "Draft or unofficial policy superseded by official/final policy." });
    }
  }

  const activePolicies = nonDraftPolicies.length > 0 ? nonDraftPolicies : [];

  // Build consolidated active policy per attribute, tracking conflicts & doc IDs
  const policyState = {}; // attr -> { value, docId, conflictDocIds: [] }
  const policyAttributes = ["minCgpa", "maxBacklogs", "minAttendance", "noPriorOffer", "noDisciplinaryHold", "gradYear", "allowedBranches"];

  // Sort active policies by authorityRank asc so higher rank overwrites lower rank,
  // while equal rank with different values creates a conflict!
  const sortedPolicies = [...activePolicies].sort((a, b) => a.auth.authorityRank - b.auth.authorityRank);
  for (const p of sortedPolicies) {
    for (const attr of policyAttributes) {
      if (p.policyRules[attr] === undefined) continue;
      const existing = policyState[attr];
      if (!existing) {
        policyState[attr] = { value: p.policyRules[attr], docId: p.id, rank: p.auth.authorityRank, conflictDocIds: [] };
      } else if (p.auth.authorityRank > existing.rank) {
        discardedDocs.push({ id: existing.docId, reason: `Policy ${attr} overridden by higher-authority ${p.id}.` });
        policyState[attr] = { value: p.policyRules[attr], docId: p.id, rank: p.auth.authorityRank, conflictDocIds: [] };
      } else if (JSON.stringify(existing.value) !== JSON.stringify(p.policyRules[attr])) {
        // Prefer company-specific over general if one mentions company and the other doesn't
        const existingDoc = annotated.find((d) => d.id === existing.docId);
        if (p.mentionsCompany && !existingDoc?.mentionsCompany) {
          discardedDocs.push({ id: existing.docId, reason: `General policy overridden by company-specific policy ${p.id}.` });
          policyState[attr] = { value: p.policyRules[attr], docId: p.id, rank: p.auth.authorityRank, conflictDocIds: [] };
        } else if (!p.mentionsCompany && existingDoc?.mentionsCompany) {
          discardedDocs.push({ id: p.id, reason: `General policy overridden by company-specific policy ${existing.docId}.` });
        } else {
          existing.conflictDocIds.push(p.id);
        }
      }
    }
  }

  // 2. Identify student fact documents for the target student
  const studentCandidates = annotated.filter(
    (d) =>
      Object.keys(d.studentFacts).length > 0 &&
      (d.mentionsStudent || !studentName)
  );

  const nonDraftStudentDocs = studentCandidates.filter((d) => !d.auth.isDraft);
  for (const ds of studentCandidates.filter((d) => d.auth.isDraft)) {
    discardedDocs.push({ id: ds.id, reason: "Unofficial or unverified student record/message." });
  }

  const factState = {}; // attr -> { value, docId, rank, conflictDocIds: [] }
  const factAttributes = ["cgpa", "activeBacklogs", "attendance", "hasPriorOffer", "hasDisciplinaryHold", "gradYear", "branch"];
  const sortedStudentDocs = [...nonDraftStudentDocs].sort((a, b) => a.auth.authorityRank - b.auth.authorityRank);

  for (const s of sortedStudentDocs) {
    for (const attr of factAttributes) {
      if (s.studentFacts[attr] === undefined) continue;
      const existing = factState[attr];
      if (!existing) {
        factState[attr] = { value: s.studentFacts[attr], docId: s.id, rank: s.auth.authorityRank, conflictDocIds: [] };
      } else if (s.auth.authorityRank > existing.rank) {
        discardedDocs.push({ id: existing.docId, reason: `Earlier ${attr} record superseded by official correction ${s.id}.` });
        factState[attr] = { value: s.studentFacts[attr], docId: s.id, rank: s.auth.authorityRank, conflictDocIds: [] };
      } else if (existing.value !== s.studentFacts[attr]) {
        existing.conflictDocIds.push(s.id);
      }
    }
  }

  // 3. Evaluate requirements against facts
  const disqualifiers = []; // { attr, policyDocId, factDocId, reason }
  const satisfied = [];     // { attr, policyDocId, factDocId }
  const missing = [];       // { attr, policyDocId }
  const conflicts = [];     // { attr, docIds }

  // Check policy conflicts
  for (const [attr, ps] of Object.entries(policyState)) {
    if (ps.conflictDocIds.length > 0) {
      conflicts.push({ attr, docIds: [ps.docId, ...ps.conflictDocIds] });
    }
  }

  // Evaluate each active policy requirement
  if (policyState.minCgpa) {
    const req = policyState.minCgpa;
    const fact = factState.cgpa;
    if (!fact) missing.push({ attr: "cgpa", policyDocId: req.docId });
    else if (fact.conflictDocIds.length > 0) conflicts.push({ attr: "cgpa", docIds: [fact.docId, ...fact.conflictDocIds] });
    else if (fact.value < req.value) {
      disqualifiers.push({
        attr: "cgpa",
        policyDocId: req.docId,
        factDocId: fact.docId,
        reason: `CGPA ${fact.value} is below required ${req.value}.`
      });
    } else {
      satisfied.push({ attr: "cgpa", policyDocId: req.docId, factDocId: fact.docId });
    }
  }

  if (policyState.maxBacklogs) {
    const req = policyState.maxBacklogs;
    const fact = factState.activeBacklogs;
    if (!fact) missing.push({ attr: "activeBacklogs", policyDocId: req.docId });
    else if (fact.conflictDocIds.length > 0) conflicts.push({ attr: "activeBacklogs", docIds: [fact.docId, ...fact.conflictDocIds] });
    else if (fact.value > req.value) {
      disqualifiers.push({
        attr: "activeBacklogs",
        policyDocId: req.docId,
        factDocId: fact.docId,
        reason: `Active backlogs (${fact.value}) exceed allowed maximum (${req.value}).`
      });
    } else {
      satisfied.push({ attr: "activeBacklogs", policyDocId: req.docId, factDocId: fact.docId });
    }
  }

  if (policyState.minAttendance) {
    const req = policyState.minAttendance;
    const fact = factState.attendance;
    if (!fact) missing.push({ attr: "attendance", policyDocId: req.docId });
    else if (fact.conflictDocIds.length > 0) conflicts.push({ attr: "attendance", docIds: [fact.docId, ...fact.conflictDocIds] });
    else if (fact.value < req.value) {
      disqualifiers.push({
        attr: "attendance",
        policyDocId: req.docId,
        factDocId: fact.docId,
        reason: `Attendance ${fact.value}% is below required ${req.value}%.`
      });
    } else {
      satisfied.push({ attr: "attendance", policyDocId: req.docId, factDocId: fact.docId });
    }
  }

  if (policyState.noPriorOffer) {
    const req = policyState.noPriorOffer;
    const fact = factState.hasPriorOffer;
    if (!fact) missing.push({ attr: "hasPriorOffer", policyDocId: req.docId });
    else if (fact.conflictDocIds.length > 0) conflicts.push({ attr: "hasPriorOffer", docIds: [fact.docId, ...fact.conflictDocIds] });
    else if (fact.value === true) {
      disqualifiers.push({
        attr: "hasPriorOffer",
        policyDocId: req.docId,
        factDocId: fact.docId,
        reason: "Student already holds a prior offer."
      });
    } else {
      satisfied.push({ attr: "hasPriorOffer", policyDocId: req.docId, factDocId: fact.docId });
    }
  }

  if (policyState.noDisciplinaryHold) {
    const req = policyState.noDisciplinaryHold;
    const fact = factState.hasDisciplinaryHold;
    if (!fact) missing.push({ attr: "hasDisciplinaryHold", policyDocId: req.docId });
    else if (fact.conflictDocIds.length > 0) conflicts.push({ attr: "hasDisciplinaryHold", docIds: [fact.docId, ...fact.conflictDocIds] });
    else if (fact.value === true) {
      disqualifiers.push({
        attr: "hasDisciplinaryHold",
        policyDocId: req.docId,
        factDocId: fact.docId,
        reason: "Student has an active disciplinary hold."
      });
    } else {
      satisfied.push({ attr: "hasDisciplinaryHold", policyDocId: req.docId, factDocId: fact.docId });
    }
  }

  if (policyState.gradYear) {
    const req = policyState.gradYear;
    const fact = factState.gradYear;
    if (!fact) missing.push({ attr: "gradYear", policyDocId: req.docId });
    else if (fact.conflictDocIds.length > 0) conflicts.push({ attr: "gradYear", docIds: [fact.docId, ...fact.conflictDocIds] });
    else if (fact.value !== req.value) {
      disqualifiers.push({
        attr: "gradYear",
        policyDocId: req.docId,
        factDocId: fact.docId,
        reason: `Graduation year ${fact.value} does not match required ${req.value}.`
      });
    } else {
      satisfied.push({ attr: "gradYear", policyDocId: req.docId, factDocId: fact.docId });
    }
  }

  if (policyState.allowedBranches) {
    const req = policyState.allowedBranches;
    const fact = factState.branch;
    if (!fact) missing.push({ attr: "branch", policyDocId: req.docId });
    else if (fact.conflictDocIds.length > 0) conflicts.push({ attr: "branch", docIds: [fact.docId, ...fact.conflictDocIds] });
    else if (!req.value.includes(fact.value)) {
      disqualifiers.push({
        attr: "branch",
        policyDocId: req.docId,
        factDocId: fact.docId,
        reason: `Branch ${fact.value} is not in allowed branches (${req.value.join(", ")}).`
      });
    } else {
      satisfied.push({ attr: "branch", policyDocId: req.docId, factDocId: fact.docId });
    }
  }

  let decision = "insufficient_info";
  let evidenceSet = [];
  let reasoning = "";

  // Proven disqualifier suffices to rule the student out!
  if (disqualifiers.length > 0) {
    decision = "ineligible";
    const first = disqualifiers[0];
    evidenceSet = [first.policyDocId, first.factDocId];
    reasoning = `Ineligible: ${first.reason}`;
  } else if (conflicts.length > 0) {
    decision = "insufficient_info";
    evidenceSet = conflicts.flatMap((c) => c.docIds);
    reasoning = `Conflicting equal-authority records for ${conflicts.map((c) => c.attr).join(", ")}.`;
  } else if (Object.keys(policyState).length === 0) {
    decision = "insufficient_info";
    evidenceSet = [...draftPolicies.map((d) => d.id), ...nonDraftStudentDocs.map((d) => d.id)];
    reasoning = "No final official eligibility policy found for this drive.";
  } else if (missing.length > 0) {
    decision = "insufficient_info";
    evidenceSet = [
      ...missing.map((m) => m.policyDocId),
      ...satisfied.flatMap((s) => [s.policyDocId, s.factDocId])
    ];
    reasoning = `Missing verified student record(s) for: ${missing.map((m) => m.attr).join(", ")}.`;
  } else {
    decision = "eligible";
    evidenceSet = satisfied.flatMap((s) => [s.policyDocId, s.factDocId]);
    reasoning = "Eligible: all final policy requirements are satisfied by verified student records.";
  }

  const evidence = sanitizeEvidence(evidenceSet, validIds, docs);

  return {
    caseId,
    decision: VALID_DECISIONS.has(decision) ? decision : "insufficient_info",
    evidence,
    reasoning,
    discardedDocs,
    latencyMs: Date.now() - start
  };
}

/**
 * Guarantee 1..5 distinct valid document IDs from input documents.
 */
export function sanitizeEvidence(candidateIds, validIds, docs) {
  const result = [];
  const seen = new Set();
  for (const rawId of candidateIds) {
    const id = String(rawId || "").trim();
    if (id && validIds.has(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
      if (result.length === 5) return result;
    }
  }
  if (result.length === 0 && docs.length > 0) {
    for (const d of docs) {
      if (!seen.has(d.id)) {
        seen.add(d.id);
        result.push(d.id);
        if (result.length >= 1) break;
      }
    }
  }
  return result;
}

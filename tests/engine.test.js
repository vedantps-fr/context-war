import test from "node:test";
import assert from "node:assert/strict";
import { evaluateContextWar } from "../src/engine.js";
import { SAMPLE_CASES } from "../src/sampleCases.js";

test("Nexa / Asha demo case ignores draft & rumor and cites [D1, D3, D5]", () => {
  const demo = SAMPLE_CASES[0];
  const res = evaluateContextWar(demo);
  assert.equal(res.decision, "eligible");
  assert.deepEqual(res.evidence.sort(), ["D1", "D3", "D5"]);
  assert.ok(res.evidence.length >= 1 && res.evidence.length <= 5);
});

test("Official correction overrides earlier backlog record", () => {
  const c = SAMPLE_CASES[1];
  const res = evaluateContextWar(c);
  assert.equal(res.decision, "eligible");
  assert.deepEqual(res.evidence.sort(), ["D1", "D3", "D4"]);
});

test("Proven disqualifier rules student ineligible with minimal proof", () => {
  const c = SAMPLE_CASES[2];
  const res = evaluateContextWar(c);
  assert.equal(res.decision, "ineligible");
  assert.deepEqual(res.evidence.sort(), ["D1", "D3"]);
});

test("Conflicting equal-authority official records return insufficient_info", () => {
  const c = SAMPLE_CASES[3];
  const res = evaluateContextWar(c);
  assert.equal(res.decision, "insufficient_info");
  assert.deepEqual(res.evidence.sort(), ["D2", "D3"]);
});

test("Missing required student record returns insufficient_info with 1..5 valid IDs", () => {
  const res = evaluateContextWar({
    caseId: "missing-cgpa",
    question: "Does Meera qualify for the Nexa drive?",
    documents: [
      { id: "D1", text: "Final Policy: Nexa drive requires CGPA >= 7.0 and zero active backlogs." },
      { id: "D2", text: "Official Registrar Record: Meera has 0 active backlogs." }
    ]
  });
  assert.equal(res.decision, "insufficient_info");
  assert.ok(res.evidence.length >= 1 && res.evidence.length <= 5);
  assert.equal(new Set(res.evidence).size, res.evidence.length);
});

test("Combined CGPA + attendance policy catches attendance disqualifier", () => {
  const res = evaluateContextWar({
    caseId: "custom-skylinetech-neha",
    question: "Does Neha qualify for the SkylineTech placement drive?",
    documents: [
      { id: "D1", text: "Final Policy (Placement Office): SkylineTech drive requires minimum 8.0 CGPA and 80% attendance." },
      { id: "D2", text: "Draft Policy (Tentative): SkylineTech requires 8.5 CGPA." },
      { id: "D3", text: "Official Student Record: Neha has 8.3 CGPA." },
      { id: "D4", text: "Official Attendance Record: Neha has 72% attendance this semester." },
      { id: "D5", text: "Campus notice: Cafeteria closes at 8 PM." }
    ]
  });
  assert.equal(res.decision, "ineligible");
  assert.deepEqual(res.evidence.sort(), ["D1", "D4"]);
});

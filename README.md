# Context War — Campus Placement Eligibility Engine

Built for **Klymb AI Hackathon 2026 (Way 1: Vibe Code — Problem 1: Context War)**.

## Overview
Context War evaluates whether a student qualifies for a campus placement drive given a question and a packet of up to 30 records (final policies, drafts, student records, official corrections, and distractors). It returns a strict decision (`eligible`, `ineligible`, or `insufficient_info`) and cites **1 to 5 distinct minimal evidence IDs**.

## API Specification

### `POST /api/context-war`
**Request Body (JSON):**
```json
{
  "caseId": "nexa-asha-demo",
  "question": "Does Asha qualify for the Nexa placement drive?",
  "documents": [
    { "id": "D1", "text": "Final Policy (Placement Office): Nexa placement drive requires CGPA >= 7.0 and zero active backlogs." },
    { "id": "D2", "text": "Draft Policy (Tentative): Nexa placement drive requires minimum 7.5 CGPA (Draft, subject to change)." }
  ]
}
```

**Response Body (JSON):**
```json
{
  "caseId": "nexa-asha-demo",
  "decision": "eligible",
  "evidence": ["D1", "D3", "D5"],
  "reasoning": "Eligible: all final policy requirements are satisfied by verified student records.",
  "discardedDocs": [
    { "id": "D2", "reason": "Draft or unofficial policy superseded by official/final policy." }
  ],
  "latencyMs": 1
}
```

## Authority & Reasoning Rules
1. **Final vs. Draft Policy:** Final/official policies override draft, proposed, tentative, or rumor records.
2. **Official Corrections:** Errata, revaluations, and official corrections supersede earlier student records.
3. **Proven Disqualifier:** Any single verified disqualifier returns `ineligible` with only the minimal policy + disqualifying record IDs.
4. **Equal-Authority Conflict / Missing Facts:** Unresolved contradictions between equal-authority official records or missing required facts return `insufficient_info`.
5. **Strict Output Guarantees:** Always returns 1 to 5 distinct, valid document IDs from the input packet.

## Running Locally
```bash
npm start
# Open http://localhost:3000

npm test
```

## Pre-built Disclosure
All code, UI, test cases, and documentation in this repository were built from scratch after the hackathon kickoff on December 18, 2026. Zero external npm dependencies are required.

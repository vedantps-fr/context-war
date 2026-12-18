# AI-Usage Log (`PROMPTS.md`) — Context War

**Team:** VPS_1 (`Vedant Santaji`)
**Track:** Way 1 — Vibe Code Hackathon (Problem 1: Context War)

## Build & Iteration Log

### 1. Problem Analysis & API Contract Design
- **Goal:** Design a zero-dependency Node.js backend + Vercel-compatible `POST /api/context-war` endpoint that strictly enforces the 1–5 distinct document ID constraint and handles authority hierarchy (final policy > draft, official correction > earlier record, equal-authority conflict > `insufficient_info`).
- **Iteration:** Structured `src/engine.js` with separate authority classification, entity extraction, policy/fact parsing, and minimal evidence sanitization (`sanitizeEvidence`).

### 2. Adversarial Edge-Case Testing
- **Goal:** Verify that outdated drafts (`D2` in the Nexa/Asha demo), WhatsApp rumors (`D4`), revaluation corrections (`Vikram`), single-offer disqualifiers (`Sneha`), and conflicting official records (`Arjun`) all produce minimal, exact evidence sets.
- **Iteration:** Added 4 full 30-record benchmark packets in `src/sampleCases.js` and automated `node --test` assertions in `tests/engine.test.js`.

### 3. Tactical HUD Interface
- **Goal:** Build a dark cyber-ops HUD dashboard matching the user's reference visual design (`Orbitron` + `JetBrains Mono` + `Inter`, obsidian `#050a12` canvas, 5-column KPI strip with glowing left-edge accents, live `POST /api/context-war` runner, 30-record inspector, and Klymb scoring simulator).
- **Iteration:** Implemented `public/index.html`, `public/styles.css`, and `public/app.js` with live API calls and real-time score calculation.

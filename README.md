# The Lost & Found Detective

An AI-powered campus and public-space lost-and-found platform that intelligently matches lost belongings with found submissions using **multimodal image analysis, natural-language extraction, campus geospatial proximity, timestamp causality, and blind ownership verification**.

---

## Core Architecture & 6 Specialized Agents

1. **Image Intelligence Agent** (`src/lib/server/ai/image-intelligence.ts`) — Analyzes uploaded item photos with Google Gemini Vision to extract object category, colors, nullable brand/model, distinctive visual features, PII redaction flags, and image quality limitations without inventing unseen traits.
2. **Description Extraction Agent** (`src/lib/server/ai/description-extraction.ts`) — Normalizes spelling/typos, extracts structured attributes and distinctive characteristics, and falls back deterministically when offline.
3. **Lost & Found Matching Agent** (`src/lib/server/ai/matching-agent.ts`) — Ranks candidates using a weighted scoring heuristic (`38%` distinctive traits, `20%` image similarity, `16%` brand/model, `10%` color/category, `8%` spatial, `8%` temporal), excludes incompatible categories, and caps generic color/category matches (`<= 48`) so they are never treated as ownership proof.
4. **Ownership Verification Agent** (`src/lib/server/ai/verification-agent.ts`) — Generates blind ownership verification questions from private reporter traits (never leaking answers) and grades responses semantically, routing uncertain or flagged claims to campus staff.
5. **Notification Agent** (`src/lib/server/ai/notification-agent.ts`) — Dispatches deduplicated, privacy-safe in-app and Firebase Cloud Messaging (FCM) Web Push alerts without disclosing confidential item details or personal contact info.
6. **Recovery Agent** (`src/lib/server/ai/recovery-agent.ts`) — Schedules staffed campus desk pickups with HMAC-hashed single-use handoff codes and requires **both-party confirmation** before closing linked reports as `recovered`.

All six agents are coordinated by the central **Detective Orchestrator** (`src/lib/server/ai/orchestrator.ts`) with persistent workflow states (`agentWorkflows`), immutable audit logs (`agentAuditLogs`), and stage-level failure recovery.

---

## Tech Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui (Radix primitives), Lucide icons
- **Backend & Database:** Next.js Route Handlers, Firebase Authentication, Cloud Firestore, Firebase Cloud Storage, Firebase Cloud Messaging
- **AI & Maps:** Google Gemini API (`@google/genai`), Google Maps Platform (Maps JS, Places Autocomplete, Geocoding, Distance Matrix)
- **Testing:** Vitest (unit, AI contract, orchestrator, and API integration tests) & Playwright (end-to-end user journeys)

---

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   ```bash
   cp .env.example .env.local
   ```
   Fill in your Firebase Client/Admin credentials, `GEMINI_API_KEY`, and Google Maps keys (see `docs/GOOGLE_SERVICES_SETUP.md`).
3. **Run development server:**
   ```bash
   npm run dev
   ```
4. **Build for production (Windows Webpack build recommended):**
   ```bash
   npx next build --webpack
   npm start
   ```

---

## Running Tests

- **Unit, AI, Multi-Agent, & API Integration Tests (Vitest):**
  ```bash
  npm test
  ```
- **End-to-End Browser Journeys (Playwright):**
  ```bash
  npx next build --webpack
  npm run test:e2e
  ```
- **Type Check & Lint:**
  ```bash
  npx tsc --noEmit
  npm run lint
  ```

---

## Key Project Documentation

- Firestore Schema & Collections: `docs/FIRESTORE_SCHEMA.md`
- Firestore & Storage Security Rules: `firestore.rules`, `storage.rules`, `firestore.indexes.json`
- Google Services Setup Guide: `docs/GOOGLE_SERVICES_SETUP.md`
- Deployment Guide: `docs/DEPLOYMENT.md`
- Live Hackathon Demo Script: `docs/DEMO_SCRIPT.md`
- QA Test Report & Evaluation Scorecard: `docs/TEST_REPORT.md`, `docs/EVALUATION_SCORECARD.md`

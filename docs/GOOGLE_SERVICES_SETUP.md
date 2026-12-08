# Google Services Integration & Setup Guide

This document explains how to configure all six Google services used by **The Lost & Found Detective**. No API keys or service account secrets are stored in source control.

---

## 1. Environment Variables Setup

Copy the template file to `.env.local`:

```bash
cp .env.example .env.local
```

Never commit `.env.local`. Keep server-only credentials without the `NEXT_PUBLIC_` prefix.

---

## 2. Firebase Project (Auth, Firestore, Cloud Storage, FCM)

1. Create a Firebase project in the [Firebase Console](https://console.firebase.google.com/).
2. **Firebase Authentication:**
   - Enable **Email/Password** (and optionally **Google**) under *Build > Authentication > Sign-in method*.
   - Copy the Firebase Web API Key into `FIREBASE_WEB_API_KEY` (server-only) and Web App config keys into `NEXT_PUBLIC_FIREBASE_*`.
3. **Firebase Cloud Firestore:**
   - Create a Firestore database in production mode.
   - Deploy rules and composite indexes:
     ```bash
     firebase deploy --only firestore:rules,firestore:indexes
     ```
   - Schema and collection details are documented in `docs/FIRESTORE_SCHEMA.md`.
4. **Firebase Cloud Storage:**
   - Enable Cloud Storage and set `FIREBASE_STORAGE_BUCKET` and `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`.
   - Deploy storage security rules:
     ```bash
     firebase deploy --only storage
     ```
   - Uploads are validated server-side (`POST /api/uploads`) for MIME type (`image/jpeg`, `image/png`, `image/webp`), magic bytes, and 5 MB max size. Found-item photos under `uploads/found/{uid}/*` are restricted to the finder and campus staff.
5. **Firebase Admin SDK (Server-Side):**
   - Generate a service account key under *Project Settings > Service accounts*.
   - Populate `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` (escape newlines as `\n`).
   - To grant a user `staff` or `admin` role, update both their Firebase Auth custom claims (`role: "staff"` or `"admin"`) and `users/{uid}.role`.
6. **Firebase Cloud Messaging (FCM Web Push):**
   - Under *Project Settings > Cloud Messaging > Web configuration*, generate a Web Push certificate key pair.
   - Copy the public VAPID key into `NEXT_PUBLIC_FIREBASE_VAPID_KEY`.
   - The service worker at `public/firebase-messaging-sw.js` handles background push events without embedding keys. Users can opt in from `/dashboard#notifications`.

---

## 3. Google Gemini API

1. Generate an API key in [Google AI Studio](https://aistudio.google.com/).
2. Set `GEMINI_API_KEY` (server-only, never `NEXT_PUBLIC_`) and optionally `GEMINI_MODEL=gemini-2.5-flash`.
3. Gemini powers:
   - `src/lib/server/ai/image-intelligence.ts` — visual attribute extraction + quality limitation reporting
   - `src/lib/server/ai/description-extraction.ts` — attribute normalization & spelling correction
   - `src/lib/server/ai/matching-agent.ts` — pairwise visual/semantic comparison & explanations
   - `src/lib/server/ai/verification-agent.ts` — blind ownership challenge generation & grading
4. Rate limits (`15 req/min` on AI reports/analysis, `20 req/min` on matching, `10 req/min` on verification) and exponential-backoff retries (`withRetry`) protect upstream quotas.

---

## 4. Google Maps Platform

1. In Google Cloud Console, enable:
   - **Maps JavaScript API** (browser)
   - **Places API** (browser autocomplete)
   - **Geocoding API** (server-side address lookup)
   - **Distance Matrix API** (server-side walking proximity)
2. Create **two restricted API keys**:
   - `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`: Restrict by **HTTP referrer** (your app domain + `localhost:3000/*`) and limit to Maps JavaScript API + Places API.
   - `GOOGLE_MAPS_SERVER_API_KEY`: Restrict by **server IP** and limit to Geocoding API + Distance Matrix API.
3. Configure daily quota caps in Google Cloud Console alongside the built-in `30 req/min` per-user rate limit on `/api/maps/geocode` and `/api/maps/proximity`.
4. Privacy protection: `obfuscateApproximateLocation` snaps coordinates onto an approximate zone radius so unverified claimants never receive exact finder coordinates.

---

## 5. Verification & Demo Seeding

- Run automated tests across all 6 Google integrations and multi-agent workflows:
  ```bash
  npm test
  ```
- Seed isolated demo data only in non-production environments:
  ```bash
  ALLOW_DEMO_SEED=true npm run seed:demo
  ```

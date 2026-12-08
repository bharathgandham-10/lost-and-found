# Deployment Instructions — The Lost & Found Detective

## 1. Prerequisites
- Node.js 22+
- A Firebase project with Authentication, Firestore, Cloud Storage, and Cloud Messaging enabled
- Google AI Studio API key (`GEMINI_API_KEY`)
- Google Cloud Maps Platform keys (`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `GOOGLE_MAPS_SERVER_API_KEY`)
- Firebase CLI (`npm i -g firebase-tools`) for deploying security rules & indexes

---

## 2. Deploy Firebase Rules & Indexes

Authenticate and select your Firebase project:

```bash
firebase login
firebase use <your-firebase-project-id>
firebase deploy --only firestore:rules,firestore:indexes,storage
```

Verify that:
- `users`, `lostReports`, `foundReports`, `matches`, `verificationChallenges`, `notifications`, `recoveryRecords`, `agentWorkflows`, and `agentAuditLogs` rules are active.
- Composite indexes for paginated reports, matches, deduplicated notifications, workflows, and audit logs finish building in the Firebase Console.

---

## 3. Configure Production Environment Secrets

Set the following secrets in your hosting provider (Firebase App Hosting / Cloud Run / Vercel):

- **Client-safe (`NEXT_PUBLIC_*`):**
  - `NEXT_PUBLIC_FIREBASE_API_KEY`
  - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
  - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
  - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
  - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
  - `NEXT_PUBLIC_FIREBASE_APP_ID`
  - `NEXT_PUBLIC_FIREBASE_VAPID_KEY`
  - `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (HTTP-referrer restricted)
- **Server-only (NEVER prefix with `NEXT_PUBLIC_`):**
  - `FIREBASE_PROJECT_ID`
  - `FIREBASE_CLIENT_EMAIL`
  - `FIREBASE_PRIVATE_KEY`
  - `FIREBASE_STORAGE_BUCKET`
  - `FIREBASE_WEB_API_KEY`
  - `GEMINI_API_KEY`
  - `GEMINI_MODEL=gemini-2.5-flash`
  - `GOOGLE_MAPS_SERVER_API_KEY` (IP-restricted)
  - `APP_HMAC_SECRET` (strong 32+ byte random secret)
  - `ALLOW_DEMO_SEED=false` (keep disabled in production!)

---

## 4. Deploy Application

### Option A: Firebase App Hosting (Recommended Native Stack)
1. Connect your GitHub repository in Firebase Console > App Hosting.
2. Attach the environment variables/secrets above in `apphosting.yaml` or Secret Manager.
3. Push to `main` to trigger automated build and Cloud Run deployment.

### Option B: Vercel / Node Server
1. Run `npm ci`
2. Build: `npx next build --webpack` (or `npm run build` on Linux/macOS)
3. Start: `npm start`

---

## 5. Post-Deployment Verification
1. Visit `/login`, register a test account, and confirm `users/{uid}` is created in Firestore.
2. Promote an initial campus moderator account by setting custom claim `{ role: "admin" }` via Firebase Admin SDK and updating `users/{uid}.role = "admin"`.
3. Submit a lost report and verify `aiAnalysis` and `agentWorkflows/{id}` appear in Firestore without exposing `hiddenVerificationTrait` or private emails to other users.

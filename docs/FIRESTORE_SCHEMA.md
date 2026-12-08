# Firestore Schema & Security Rules Reference

All backend data lives in Firebase Cloud Firestore across seven top-level collections, paired with Cloud Storage for validated item images.

## Collections

### 1. `users/{uid}`
- `uid` (`string`): Firebase Auth UID
- `email` (`string`): User email address (private to owner & staff)
- `displayName` (`string`): Display name
- `phoneNumber` (`string | null`): Optional contact number (private to owner & staff)
- `campusId` (`string | null`): Optional institutional ID (private to owner & staff)
- `role` (`"user" | "staff" | "admin"`): RBAC role enforced server-side & in rules
- `fcmTokens` (`Array<{ token, updatedAt, platform }>`): Web Push registration tokens
- `notificationPrefs` (`{ pushEnabled: boolean, emailFallback: boolean }`)
- `isDemo` (`boolean`): `false` in production; `true` only for isolated demo seed records
- `createdAt`, `updatedAt` (`Timestamp`)

### 2. `lostReports/{reportId}`
- `id`, `reporterId`, `reporterName`, `reporterEmail` (sanitized on public reads)
- `status`: `"open" | "matched" | "claimed" | "recovered" | "archived" | "flagged"`
- `title`, `category`, `description`, `color`, `brand`
- `attributes`: `{ colors[], brand?, distinguishingFeatures[], extractedKeywords[] }`
- `imageUrls`: `string[]`
- `location`: `{ lat, lng, label, building?, placeId?, radiusMeters }`
- `eventTimestamp` (`Timestamp`): Approximate date & time last seen
- `additionalIdentifyingInfo` (`string`): Private traits stripped from non-owner reads
- `dedupeKey` (`string`): HMAC signature preventing duplicate submissions
- `suspiciousFlag?`: `{ flagged, reason, flaggedAt }`
- `isDemo` (`boolean`), `createdAt`, `updatedAt` (`Timestamp`)

### 3. `foundReports/{reportId}`
- Same core fields as `lostReports`, plus:
- `custodyType`: `"finder_held" | "venue_desk"`
- `venueName?`: `string`
- `hiddenVerificationTrait` (`string`): Strictly private; never exposed to claimants
- `imageUrls`: Stored privately under `uploads/found/{uid}/*` and gated by authorization

### 4. `matches/{matchId}`
- Deterministic ID `${lostReportId}_${foundReportId}`
- `lostReportId`, `foundReportId`, `lostUserId`, `foundUserId`
- `score` (`number`, 0–100), `scoreBreakdown` (`{ visual, semantic, spatial, temporal }`), `rationale` (`string[]`)
- `status`: `"suggested" | "verification_in_progress" | "verified" | "needs_staff_review" | "rejected" | "recovered"`
- `isDemo` (`boolean`), `createdAt`, `updatedAt` (`Timestamp`)

### 5. `verificationChallenges/{matchId}`
- `id`, `matchId`, `lostReportId`, `foundReportId`, `lostUserId`, `foundUserId`
- `questions`: `Array<{ id, prompt, hint? }>`
- `expectedKeywords`: `string[]` (server-only; client Firestore rules deny all reads)
- `submittedAnswers`: `Record<string, string>`
- `attemptCount`, `maxAttempts`, `decision`, `confidence`, `reasoning`
- `isDemo` (`boolean`), `createdAt`, `updatedAt` (`Timestamp`)

### 6. `notifications/{notificationId}`
- `id`, `userId`, `type`, `title`, `body`, `linkUrl`, `matchId?`, `read` (`boolean`)
- `isDemo` (`boolean`), `createdAt`, `updatedAt` (`Timestamp`)

### 7. `recoveryRecords/{matchId}`
- `id`, `matchId`, `lostReportId`, `foundReportId`, `lostUserId`, `foundUserId`
- `handoffMode` (`"venue_desk" | "safe_meetup"`), `meetingLocation`, `scheduledWindowLabel`
- `handoffCodeHash` (`string`, HMAC-SHA256; never exposed to client), `handoffCodeMasked` (`string`)
- `status`: `"awaiting_schedule" | "scheduled" | "completed" | "cancelled"`
- `completedBy?`, `completedAt?`, `isDemo` (`boolean`), `createdAt`, `updatedAt` (`Timestamp`)

## Security Rules & Indexes
- Firestore Rules: `firestore.rules`
- Storage Rules: `storage.rules`
- Composite Indexes: `firestore.indexes.json`

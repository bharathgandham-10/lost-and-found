export type UserRole = "user" | "staff" | "admin";

export type ItemType = "lost" | "found";

export type ItemCategory =
  | "electronics"
  | "accessories"
  | "documents"
  | "bags"
  | "keys"
  | "clothing"
  | "other";

export type ItemStatus =
  | "open"
  | "matched"
  | "claimed"
  | "recovered"
  | "archived"
  | "flagged";

export type MatchStatus =
  | "suggested"
  | "verification_in_progress"
  | "verified"
  | "needs_staff_review"
  | "rejected"
  | "recovered";

export type VerificationDecision =
  | "pending"
  | "verified"
  | "needs_staff_review"
  | "rejected";

export type RecoveryStatus =
  | "awaiting_schedule"
  | "scheduled"
  | "completed"
  | "cancelled";

export interface GeoLocation {
  lat: number;
  lng: number;
  label: string;
  building?: string;
  placeId?: string;
  radiusMeters: number;
}

export interface ItemAttributes {
  colors: string[];
  brand?: string;
  material?: string;
  distinguishingFeatures: string[];
  aiConfidence?: number;
  extractedKeywords?: string[];
}

export interface ItemReport {
  id: string;
  type: ItemType;
  reporterId: string;
  reporterName: string;
  reporterEmail: string;
  status: ItemStatus;
  title: string;
  category: ItemCategory;
  description: string;
  attributes: ItemAttributes;
  imageUrls: string[];
  location: GeoLocation;
  eventTimestamp: string;
  custodyType?: "finder_held" | "venue_desk";
  venueName?: string;
  /** Stored privately; never revealed publicly on found items */
  additionalIdentifyingInfo?: string;
  suspiciousFlag?: {
    flagged: boolean;
    reason?: string;
    flaggedAt?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface ScoreBreakdown {
  visual: number;
  semantic: number;
  spatial: number;
  temporal: number;
}

export interface VerificationQuestion {
  id: string;
  prompt: string;
  hint?: string;
  expectedKeywords?: string[];
}

export interface VerificationRecord {
  questions: VerificationQuestion[];
  submittedAnswers: Record<string, string>;
  attemptCount: number;
  maxAttempts: number;
  decision: VerificationDecision;
  confidence: number;
  reasoning?: string;
  updatedAt: string;
}

export interface RecoveryPlan {
  status: RecoveryStatus;
  handoffMode: "venue_desk" | "safe_meetup";
  meetingLocation: string;
  scheduledWindowLabel?: string;
  handoffCode?: string;
  lostPartyConfirmed?: boolean;
  foundPartyConfirmed?: boolean;
  updatedAt: string;
}

export interface MatchCandidate {
  id: string;
  lostItemId: string;
  foundItemId: string;
  lostUserId: string;
  foundUserId: string;
  score: number;
  scoreBreakdown: ScoreBreakdown;
  rationale: string[];
  status: MatchStatus;
  verification?: VerificationRecord;
  recovery?: RecoveryPlan;
  createdAt: string;
  updatedAt: string;
}

export interface DetectiveNotification {
  id: string;
  userId: string;
  type:
    | "match_found"
    | "verification_ready"
    | "verification_passed"
    | "verification_review"
    | "recovery_scheduled"
    | "item_recovered";
  title: string;
  body: string;
  linkUrl: string;
  read: boolean;
  createdAt: string;
}

export interface RecoveryStory {
  id: string;
  itemTitle: string;
  category: ItemCategory;
  locationLabel: string;
  timeToRecover: string;
  confidenceScore: number;
  quote: string;
  ownerLabel: string;
}

export interface CreateLostReportInput {
  title: string;
  category: ItemCategory;
  description: string;
  color: string;
  brand: string;
  location: GeoLocation;
  eventTimestamp: string;
  additionalIdentifyingInfo: string;
  imageUrls: string[];
}

export interface CreateFoundReportInput {
  title: string;
  category: ItemCategory;
  description: string;
  color: string;
  brand: string;
  location: GeoLocation;
  eventTimestamp: string;
  custodyType: "finder_held" | "venue_desk";
  venueName?: string;
  hiddenVerificationTrait: string;
  imageUrls: string[];
}

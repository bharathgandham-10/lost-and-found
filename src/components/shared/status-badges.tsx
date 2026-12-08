import React from "react";
import { Badge } from "@/components/ui/badge";
import type {
  ItemCategory,
  ItemStatus,
  MatchStatus,
  RecoveryStatus,
  VerificationDecision,
} from "@/types";

const ITEM_STATUS_CONFIG: Record<
  ItemStatus,
  { label: string; variant: "indigo" | "emerald" | "amber" | "rose" | "cyan" | "secondary" }
> = {
  open: { label: "Active Search", variant: "cyan" },
  matched: { label: "AI Match Found", variant: "indigo" },
  claimed: { label: "Claim Submitted", variant: "amber" },
  recovered: { label: "Recovered", variant: "emerald" },
  archived: { label: "Archived", variant: "secondary" },
  flagged: { label: "Flagged Review", variant: "rose" },
};

const MATCH_STATUS_CONFIG: Record<
  MatchStatus,
  { label: string; variant: "indigo" | "emerald" | "amber" | "rose" | "cyan" | "secondary" }
> = {
  suggested: { label: "New Match", variant: "indigo" },
  verification_in_progress: { label: "Verifying", variant: "amber" },
  verified: { label: "Ownership Verified", variant: "emerald" },
  needs_staff_review: { label: "Staff Review", variant: "amber" },
  rejected: { label: "Not a Match", variant: "rose" },
  recovered: { label: "Recovered", variant: "emerald" },
};

const VERIFY_CONFIG: Record<
  VerificationDecision,
  { label: string; variant: "indigo" | "emerald" | "amber" | "rose" | "secondary" }
> = {
  pending: { label: "Awaiting Answers", variant: "indigo" },
  verified: { label: "Verified Owner", variant: "emerald" },
  needs_staff_review: { label: "Escalated to Staff", variant: "amber" },
  rejected: { label: "Retry Required", variant: "rose" },
};

const RECOVERY_CONFIG: Record<
  RecoveryStatus,
  { label: string; variant: "indigo" | "emerald" | "amber" | "secondary" }
> = {
  awaiting_schedule: { label: "Choose Pickup Slot", variant: "amber" },
  scheduled: { label: "Pickup Scheduled", variant: "indigo" },
  completed: { label: "Handed Off", variant: "emerald" },
  cancelled: { label: "Cancelled", variant: "secondary" },
};

const CATEGORY_LABELS: Record<ItemCategory, string> = {
  electronics: "Electronics",
  accessories: "Bottles & Accessories",
  documents: "IDs & Documents",
  bags: "Bags & Backpacks",
  keys: "Keys & Lanyards",
  clothing: "Clothing & Gear",
  other: "Other",
};

export function ItemStatusBadge({ status }: { status: ItemStatus }) {
  const cfg = ITEM_STATUS_CONFIG[status];
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function MatchStatusBadge({ status }: { status: MatchStatus }) {
  const cfg = MATCH_STATUS_CONFIG[status];
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function VerificationBadge({
  decision,
}: {
  decision: VerificationDecision;
}) {
  const cfg = VERIFY_CONFIG[decision];
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function RecoveryStatusBadge({ status }: { status: RecoveryStatus }) {
  const cfg = RECOVERY_CONFIG[status];
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function CategoryBadge({ category }: { category: ItemCategory }) {
  return <Badge variant="outline">{CATEGORY_LABELS[category]}</Badge>;
}

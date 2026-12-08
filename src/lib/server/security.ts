import "server-only";

import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { obfuscateApproximateLocation } from "@/lib/geo";
import { getServerEnv } from "@/lib/server/env";
import type { GeoLocation, UserRole } from "@/types";

export function nowTimestamp(): Timestamp {
  return Timestamp.now();
}

export function toTimestamp(isoDate: string): Timestamp {
  return Timestamp.fromDate(new Date(isoDate));
}

export function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === "string") {
    return value;
  }
  return new Date().toISOString();
}

export function computeReportDedupeKey(params: {
  reporterId: string;
  type: "lost" | "found";
  title: string;
  category: string;
  eventTimestamp: string;
  locationLabel: string;
}): string {
  const env = getServerEnv();
  const normalizedDateHour = new Date(params.eventTimestamp)
    .toISOString()
    .slice(0, 13);
  const payload = [
    params.reporterId,
    params.type,
    params.category.toLowerCase(),
    params.title.trim().toLowerCase(),
    params.locationLabel.trim().toLowerCase(),
    normalizedDateHour,
  ].join("|");

  return crypto
    .createHmac("sha256", env.appHmacSecret)
    .update(payload)
    .digest("hex")
    .slice(0, 32);
}

export function generateHandoffCode(): string {
  const num = crypto.randomInt(100, 1000);
  const suffix = crypto.randomBytes(1).toString("hex").toUpperCase();
  return `LFD-${num}${suffix}`.slice(0, 8);
}

export function hashHandoffCode(code: string): string {
  const env = getServerEnv();
  return crypto
    .createHmac("sha256", env.appHmacSecret)
    .update(code.trim().toUpperCase())
    .digest("hex");
}

export function verifyHandoffCodeHash(
  candidateCode: string,
  storedHash: string
): boolean {
  const candidateHash = hashHandoffCode(candidateCode);
  const a = Buffer.from(candidateHash, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sanitizeUserProfile(
  doc: Record<string, unknown>,
  viewerUid: string,
  viewerRole: UserRole
) {
  const isPrivileged =
    doc.uid === viewerUid || viewerRole === "staff" || viewerRole === "admin";
  if (isPrivileged) {
    return {
      uid: doc.uid,
      email: doc.email,
      displayName: doc.displayName,
      phoneNumber: doc.phoneNumber ?? null,
      campusId: doc.campusId ?? null,
      role: doc.role ?? "user",
      notificationPrefs: doc.notificationPrefs ?? {
        pushEnabled: true,
        emailFallback: true,
      },
      createdAt: timestampToIso(doc.createdAt),
      updatedAt: timestampToIso(doc.updatedAt),
    };
  }
  return {
    uid: doc.uid,
    displayName: doc.displayName,
    role: doc.role ?? "user",
  };
}

export function sanitizeReportForViewer(
  doc: Record<string, unknown>,
  type: "lost" | "found",
  viewerUid: string,
  viewerRole: UserRole
) {
  const isOwnerOrStaff =
    doc.reporterId === viewerUid ||
    viewerRole === "staff" ||
    viewerRole === "admin";

  const rawLocation = doc.location as GeoLocation | undefined;
  const safeLocation =
    !isOwnerOrStaff && type === "found" && rawLocation
      ? {
          ...rawLocation,
          ...obfuscateApproximateLocation({
            lat: rawLocation.lat,
            lng: rawLocation.lng,
            radiusMeters: rawLocation.radiusMeters ?? 150,
          }),
        }
      : rawLocation;

  const base = {
    id: doc.id,
    type,
    reporterId: doc.reporterId,
    reporterName: doc.reporterName,
    reporterEmail: isOwnerOrStaff ? doc.reporterEmail : undefined,
    status: doc.status,
    title: doc.title,
    category: doc.category,
    description: doc.description,
    color: doc.color,
    brand: doc.brand ?? undefined,
    attributes: doc.attributes,
    imageUrls: isOwnerOrStaff || type === "lost" ? doc.imageUrls : [],
    location: safeLocation,
    eventTimestamp: timestampToIso(doc.eventTimestamp),
    custodyType: doc.custodyType ?? undefined,
    venueName: doc.venueName ?? undefined,
    suspiciousFlag: isOwnerOrStaff ? doc.suspiciousFlag : undefined,
    isDemo: Boolean(doc.isDemo),
    createdAt: timestampToIso(doc.createdAt),
    updatedAt: timestampToIso(doc.updatedAt),
  };

  if (isOwnerOrStaff) {
    return {
      ...base,
      additionalIdentifyingInfo: doc.additionalIdentifyingInfo ?? undefined,
      hiddenVerificationTrait: doc.hiddenVerificationTrait ?? undefined,
    };
  }

  return base;
}

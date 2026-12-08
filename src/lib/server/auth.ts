import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { ApiError, getAdminAuth, getAdminDb } from "@/lib/server/firebase-admin";
import type { UserRole } from "@/types";

export interface AuthenticatedUser {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
}

export function extractBearerToken(req: NextRequest): string | null {
  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  const sessionCookie = req.cookies.get("__session")?.value;
  return sessionCookie?.trim() || null;
}

export async function requireAuth(
  req: NextRequest,
  allowedRoles?: UserRole[]
): Promise<AuthenticatedUser> {
  const token = extractBearerToken(req);
  if (!token) {
    throw new ApiError(
      401,
      "UNAUTHORIZED",
      "Missing authentication token. Provide Authorization: Bearer <idToken>."
    );
  }

  const adminAuth = getAdminAuth();
  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(token, true);
  } catch {
    throw new ApiError(
      401,
      "INVALID_TOKEN",
      "Authentication token is invalid or expired."
    );
  }

  const adminDb = getAdminDb();
  const userSnap = await adminDb.collection("users").doc(decoded.uid).get();
  const userData = userSnap.data();

  const role: UserRole =
    (decoded.role as UserRole | undefined) ??
    (userData?.role as UserRole | undefined) ??
    "user";

  if (allowedRoles && !allowedRoles.includes(role)) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "You do not have permission to perform this action."
    );
  }

  return {
    uid: decoded.uid,
    email: decoded.email ?? (userData?.email as string) ?? "",
    displayName:
      (userData?.displayName as string) ??
      decoded.name ??
      decoded.email?.split("@")[0] ??
      "Campus Member",
    role,
  };
}

export function isStaffRole(role: UserRole): boolean {
  return role === "staff" || role === "admin";
}

export function handleApiError(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    (error as { digest?: string }).digest === "NEXT_PRERENDER_INTERRUPTED"
  ) {
    throw error;
  }

  if (error instanceof ApiError) {
    const headers: Record<string, string> = {};
    if (
      error.status === 429 &&
      error.details &&
      typeof error.details === "object" &&
      "retryAfterSeconds" in error.details
    ) {
      headers["Retry-After"] = String(
        (error.details as { retryAfterSeconds: number }).retryAfterSeconds
      );
    }

    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      },
      { status: error.status, headers }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed.",
          details: error.flatten(),
        },
      },
      { status: 400 }
    );
  }

  console.error("[API Error]", error);
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected server error occurred.",
      },
    },
    { status: 500 }
  );
}

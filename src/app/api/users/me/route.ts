import { NextResponse, type NextRequest } from "next/server";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import { nowTimestamp, sanitizeUserProfile } from "@/lib/server/security";
import { updateProfileSchema } from "@/lib/server/validation";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const db = getAdminDb();
    const userRef = db.collection("users").doc(user.uid);
    const snap = await userRef.get();

    if (!snap.exists) {
      const now = nowTimestamp();
      const created = {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        fcmTokens: [],
        notificationPrefs: { pushEnabled: true, emailFallback: true },
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      };
      await userRef.set(created);
      return NextResponse.json({
        user: sanitizeUserProfile(created, user.uid, user.role),
      });
    }

    return NextResponse.json({
      user: sanitizeUserProfile(
        snap.data() as Record<string, unknown>,
        user.uid,
        user.role
      ),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = await req.json();
    const parsed = updateProfileSchema.parse(body);

    const db = getAdminDb();
    const userRef = db.collection("users").doc(user.uid);
    const snap = await userRef.get();
    if (!snap.exists) {
      throw new ApiError(404, "USER_NOT_FOUND", "User profile not found.");
    }

    const existing = snap.data() as Record<string, unknown>;
    const now = nowTimestamp();
    const updates: Record<string, unknown> = { updatedAt: now };

    if (parsed.displayName !== undefined) {
      updates.displayName = parsed.displayName;
    }
    if (parsed.phoneNumber !== undefined) {
      updates.phoneNumber = parsed.phoneNumber;
    }
    if (parsed.campusId !== undefined) {
      updates.campusId = parsed.campusId;
    }
    if (parsed.notificationPrefs !== undefined) {
      updates.notificationPrefs = parsed.notificationPrefs;
    }
    if (parsed.fcmToken) {
      const currentTokens = Array.isArray(existing.fcmTokens)
        ? (existing.fcmTokens as Array<{ token: string; updatedAt: unknown }>)
        : [];
      const filtered = currentTokens.filter((t) => t.token !== parsed.fcmToken);
      updates.fcmTokens = [
        { token: parsed.fcmToken, updatedAt: now, platform: "web" },
        ...filtered,
      ].slice(0, 5);
    }

    await userRef.update(updates);
    const updatedSnap = await userRef.get();

    return NextResponse.json({
      user: sanitizeUserProfile(
        updatedSnap.data() as Record<string, unknown>,
        user.uid,
        user.role
      ),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

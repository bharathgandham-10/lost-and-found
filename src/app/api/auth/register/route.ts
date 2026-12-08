import { NextResponse, type NextRequest } from "next/server";
import { handleApiError } from "@/lib/server/auth";
import { ApiError, getAdminAuth, getAdminDb } from "@/lib/server/firebase-admin";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { nowTimestamp } from "@/lib/server/security";
import { registerSchema } from "@/lib/server/validation";

export async function POST(req: NextRequest) {
  try {
    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    enforceRateLimit({
      key: `auth:register:${clientIp}`,
      maxRequests: 10,
      windowMs: 60_000,
    });

    const body = await req.json();
    const parsed = registerSchema.parse(body);

    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();

    let userRecord;
    try {
      userRecord = await adminAuth.createUser({
        email: parsed.email,
        password: parsed.password,
        displayName: parsed.displayName,
      });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === "auth/email-already-exists") {
        throw new ApiError(
          409,
          "EMAIL_EXISTS",
          "An account with this email address already exists."
        );
      }
      throw err;
    }

    await adminAuth.setCustomUserClaims(userRecord.uid, { role: "user" });

    const now = nowTimestamp();
    const profileDoc = {
      uid: userRecord.uid,
      email: parsed.email,
      displayName: parsed.displayName,
      campusId: parsed.campusId ?? null,
      phoneNumber: null,
      role: "user",
      fcmTokens: [],
      notificationPrefs: {
        pushEnabled: true,
        emailFallback: true,
      },
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };

    await adminDb.collection("users").doc(userRecord.uid).set(profileDoc);

    const customToken = await adminAuth.createCustomToken(userRecord.uid, {
      role: "user",
    });

    return NextResponse.json(
      {
        user: {
          uid: userRecord.uid,
          email: parsed.email,
          displayName: parsed.displayName,
          campusId: parsed.campusId ?? null,
          role: "user",
        },
        customToken,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

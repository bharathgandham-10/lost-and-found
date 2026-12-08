import { NextResponse, type NextRequest } from "next/server";
import { handleApiError } from "@/lib/server/auth";
import { getServerEnv } from "@/lib/server/env";
import { ApiError, getAdminAuth, getAdminDb } from "@/lib/server/firebase-admin";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { nowTimestamp, sanitizeUserProfile } from "@/lib/server/security";
import { loginSchema } from "@/lib/server/validation";

export async function POST(req: NextRequest) {
  try {
    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    enforceRateLimit({
      key: `auth:login:${clientIp}`,
      maxRequests: 15,
      windowMs: 60_000,
    });

    const body = await req.json();
    const parsed = loginSchema.parse(body);

    const env = getServerEnv();
    if (!env.firebaseWebApiKey) {
      throw new ApiError(
        503,
        "AUTH_API_KEY_MISSING",
        "FIREBASE_WEB_API_KEY is not configured in server environment variables."
      );
    }

    const authRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(
        env.firebaseWebApiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: parsed.email,
          password: parsed.password,
          returnSecureToken: true,
        }),
      }
    );

    const authJson = (await authRes.json()) as {
      idToken?: string;
      refreshToken?: string;
      expiresIn?: string;
      localId?: string;
      error?: { message?: string };
    };

    if (!authRes.ok || !authJson.idToken || !authJson.localId) {
      throw new ApiError(
        401,
        "INVALID_CREDENTIALS",
        "Invalid email or password."
      );
    }

    const adminAuth = getAdminAuth();
    const decoded = await adminAuth.verifyIdToken(authJson.idToken, true);
    const adminDb = getAdminDb();

    const userRef = adminDb.collection("users").doc(decoded.uid);
    const snap = await userRef.get();
    const now = nowTimestamp();

    let profileData: Record<string, unknown>;
    if (!snap.exists) {
      profileData = {
        uid: decoded.uid,
        email: decoded.email ?? parsed.email,
        displayName: decoded.name ?? parsed.email.split("@")[0],
        role: "user",
        fcmTokens: [],
        notificationPrefs: { pushEnabled: true, emailFallback: true },
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      };
      await userRef.set(profileData);
    } else {
      profileData = snap.data() as Record<string, unknown>;
    }

    const response = NextResponse.json({
      idToken: authJson.idToken,
      refreshToken: authJson.refreshToken,
      expiresIn: authJson.expiresIn,
      user: sanitizeUserProfile(
        profileData,
        decoded.uid,
        (profileData.role as "user" | "staff" | "admin") ?? "user"
      ),
    });

    response.cookies.set("__session", authJson.idToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: Number(authJson.expiresIn ?? 3600),
    });

    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

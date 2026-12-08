import { NextResponse, type NextRequest } from "next/server";
import { extractBearerToken, handleApiError } from "@/lib/server/auth";
import { getAdminAuth, isFirebaseAdminConfigured } from "@/lib/server/firebase-admin";

export async function POST(req: NextRequest) {
  try {
    const token = extractBearerToken(req);
    if (token && isFirebaseAdminConfigured()) {
      try {
        const adminAuth = getAdminAuth();
        const decoded = await adminAuth.verifyIdToken(token);
        await adminAuth.revokeRefreshTokens(decoded.uid);
      } catch {
        // Ignore expired/invalid token during logout
      }
    }

    const res = NextResponse.json({ ok: true });
    res.cookies.set("__session", "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}

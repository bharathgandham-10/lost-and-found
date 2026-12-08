import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import { nowTimestamp, timestampToIso, toTimestamp } from "@/lib/server/security";

const listNotificationsSchema = z.object({
  includeDemo: z.enum(["true", "false"]).default("false"),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().datetime({ offset: true }).optional(),
});

const markReadSchema = z.object({
  notificationId: z.string().trim().min(1).optional(),
  markAll: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const query = listNotificationsSchema.parse(
      Object.fromEntries(req.nextUrl.searchParams.entries())
    );
    const includeDemo = query.includeDemo === "true";

    let ref = getAdminDb()
      .collection("notifications")
      .where("userId", "==", user.uid)
      .orderBy("createdAt", "desc") as FirebaseFirestore.Query;
    if (query.cursor) {
      ref = ref.startAfter(toTimestamp(query.cursor));
    }

    const snap = await ref.limit(query.limit + 1).get();

    const filtered = snap.docs
      .map((d) => d.data())
      .filter((n) => includeDemo || n.isDemo !== true);

    const hasMore = filtered.length > query.limit;
    const notifications = filtered.slice(0, query.limit).map((n) => ({
      id: n.id,
      userId: n.userId,
      type: n.type,
      title: n.title,
      body: n.body,
      linkUrl: n.linkUrl,
      matchId: n.matchId ?? null,
      read: Boolean(n.read),
      createdAt: timestampToIso(n.createdAt),
    }));

    const nextCursor =
      hasMore && notifications.length > 0
        ? notifications[notifications.length - 1].createdAt
        : null;

    return NextResponse.json({ notifications, hasMore, nextCursor });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = await req.json();
    const parsed = markReadSchema.parse(body);

    const db = getAdminDb();
    const now = nowTimestamp();

    if (parsed.markAll) {
      const snap = await db
        .collection("notifications")
        .where("userId", "==", user.uid)
        .where("read", "==", false)
        .get();

      const batch = db.batch();
      snap.docs.forEach((doc) => {
        batch.update(doc.ref, { read: true, updatedAt: now });
      });
      await batch.commit();
      return NextResponse.json({ updatedCount: snap.size });
    }

    if (!parsed.notificationId) {
      throw new ApiError(
        400,
        "MISSING_NOTIFICATION_ID",
        "Provide notificationId or markAll: true."
      );
    }

    const ref = db.collection("notifications").doc(parsed.notificationId);
    const snap = await ref.get();
    if (!snap.exists) {
      throw new ApiError(404, "NOT_FOUND", "Notification not found.");
    }
    if (snap.data()?.userId !== user.uid) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Cannot update another user's notification."
      );
    }

    await ref.update({ read: true, updatedAt: now });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

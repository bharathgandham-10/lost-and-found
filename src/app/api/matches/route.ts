import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, isStaffRole, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import {
  nowTimestamp,
  sanitizeReportForViewer,
  timestampToIso,
  toTimestamp,
} from "@/lib/server/security";
import { createMatchSchema } from "@/lib/server/validation";

const listMatchesQuerySchema = z.object({
  includeDemo: z.enum(["true", "false"]).default("false"),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().datetime({ offset: true }).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const query = listMatchesQuerySchema.parse(
      Object.fromEntries(req.nextUrl.searchParams.entries())
    );
    const includeDemo = query.includeDemo === "true";
    const db = getAdminDb();

    let docs: FirebaseFirestore.QueryDocumentSnapshot[] = [];

    if (isStaffRole(user.role)) {
      let ref = db
        .collection("matches")
        .orderBy("updatedAt", "desc") as FirebaseFirestore.Query;
      if (query.cursor) {
        ref = ref.startAfter(toTimestamp(query.cursor));
      }
      const snap = await ref.limit(query.limit + 1).get();
      docs = snap.docs;
    } else {
      const [lostSnap, foundSnap] = await Promise.all([
        db
          .collection("matches")
          .where("lostUserId", "==", user.uid)
          .orderBy("score", "desc")
          .limit(query.limit + 1)
          .get(),
        db
          .collection("matches")
          .where("foundUserId", "==", user.uid)
          .orderBy("score", "desc")
          .limit(query.limit + 1)
          .get(),
      ]);

      const merged = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
      [...lostSnap.docs, ...foundSnap.docs].forEach((d) => merged.set(d.id, d));
      docs = Array.from(merged.values());
    }

    const filteredDocs = docs.filter((d) => {
      const data = d.data();
      return includeDemo || data.isDemo !== true;
    });

    const hasMore = filteredDocs.length > query.limit;
    const pageDocs = filteredDocs.slice(0, query.limit);

    const enriched = await Promise.all(
      pageDocs.map(async (d) => {
        const m = d.data();
        const [lostSnap, foundSnap, verifySnap, recSnap] = await Promise.all([
          db.collection("lostReports").doc(String(m.lostReportId)).get(),
          db.collection("foundReports").doc(String(m.foundReportId)).get(),
          db.collection("verificationChallenges").doc(d.id).get(),
          db.collection("recoveryRecords").doc(d.id).get(),
        ]);

        const verifyData = verifySnap.data();
        const recData = recSnap.data();

        return {
          id: m.id,
          lostReportId: m.lostReportId,
          foundReportId: m.foundReportId,
          lostUserId: m.lostUserId,
          foundUserId: m.foundUserId,
          score: m.score,
          scoreBreakdown: m.scoreBreakdown,
          rationale: m.rationale,
          status: m.status,
          createdAt: timestampToIso(m.createdAt),
          updatedAt: timestampToIso(m.updatedAt),
          lostReport: lostSnap.exists
            ? sanitizeReportForViewer(
                lostSnap.data() as Record<string, unknown>,
                "lost",
                user.uid,
                user.role
              )
            : null,
          foundReport: foundSnap.exists
            ? sanitizeReportForViewer(
                foundSnap.data() as Record<string, unknown>,
                "found",
                user.uid,
                user.role
              )
            : null,
          verificationSummary: verifyData
            ? {
                decision: verifyData.decision,
                confidence: verifyData.confidence,
                attemptCount: verifyData.attemptCount,
                maxAttempts: verifyData.maxAttempts,
                questions: verifyData.questions,
              }
            : null,
          recoverySummary: recData
            ? {
                status: recData.status,
                handoffMode: recData.handoffMode,
                meetingLocation: recData.meetingLocation,
                scheduledWindowLabel: recData.scheduledWindowLabel,
                handoffCodeMasked: recData.handoffCodeMasked,
              }
            : null,
        };
      })
    );

    const nextCursor =
      hasMore && enriched.length > 0
        ? String(enriched[enriched.length - 1].updatedAt)
        : null;

    return NextResponse.json({
      matches: enriched,
      hasMore,
      nextCursor,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req, ["staff", "admin"]);
    const body = await req.json();
    const parsed = createMatchSchema.parse(body);

    const db = getAdminDb();
    const [lostSnap, foundSnap] = await Promise.all([
      db.collection("lostReports").doc(parsed.lostReportId).get(),
      db.collection("foundReports").doc(parsed.foundReportId).get(),
    ]);

    if (!lostSnap.exists || !foundSnap.exists) {
      throw new ApiError(
        404,
        "REPORTS_NOT_FOUND",
        "Both lostReportId and foundReportId must exist."
      );
    }

    const lostData = lostSnap.data() as Record<string, unknown>;
    const foundData = foundSnap.data() as Record<string, unknown>;
    const matchId = `${parsed.lostReportId}_${parsed.foundReportId}`;
    const matchRef = db.collection("matches").doc(matchId);

    if ((await matchRef.get()).exists) {
      throw new ApiError(
        409,
        "MATCH_EXISTS",
        "A match record for these two reports already exists."
      );
    }

    const now = nowTimestamp();
    const matchDoc = {
      id: matchId,
      lostReportId: parsed.lostReportId,
      foundReportId: parsed.foundReportId,
      lostUserId: lostData.reporterId,
      foundUserId: foundData.reporterId,
      score: parsed.score,
      scoreBreakdown: parsed.scoreBreakdown,
      rationale: parsed.rationale,
      status: "suggested",
      createdBy: user.uid,
      isDemo: Boolean(lostData.isDemo || foundData.isDemo),
      createdAt: now,
      updatedAt: now,
    };

    await matchRef.set(matchDoc);

    return NextResponse.json(
      {
        match: {
          ...matchDoc,
          createdAt: timestampToIso(now),
          updatedAt: timestampToIso(now),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

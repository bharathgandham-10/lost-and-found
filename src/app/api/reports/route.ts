import { NextResponse, type NextRequest } from "next/server";
import { handleApiError, isStaffRole, requireAuth } from "@/lib/server/auth";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { sanitizeReportForViewer, toTimestamp } from "@/lib/server/security";
import { listReportsQuerySchema } from "@/lib/server/validation";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const paramsObj = Object.fromEntries(req.nextUrl.searchParams.entries());
    const query = listReportsQuerySchema.parse(paramsObj);

    const db = getAdminDb();
    const includeDemo = query.includeDemo === "true";
    const mineOnly = query.mine === "true";
    const pageLimit = query.limit;

    const fetchCollection = async (
      collectionName: "lostReports" | "foundReports",
      type: "lost" | "found"
    ) => {
      let ref: FirebaseFirestore.Query = db.collection(collectionName);

      if (mineOnly) {
        ref = ref.where("reporterId", "==", user.uid);
      }
      if (query.category) {
        ref = ref.where("category", "==", query.category);
      }
      if (query.status) {
        ref = ref.where("status", "==", query.status);
      }
      if (!includeDemo) {
        ref = ref.where("isDemo", "==", false);
      }

      ref = ref.orderBy("createdAt", "desc");
      if (query.cursor) {
        ref = ref.startAfter(toTimestamp(query.cursor));
      }

      // Fetch pageLimit + 1 to detect whether more pages exist
      const snap = await ref.limit(pageLimit + 1).get();

      return snap.docs
        .map((d) => d.data() as Record<string, unknown>)
        .filter((doc) => {
          if (
            doc.status === "flagged" &&
            doc.reporterId !== user.uid &&
            !isStaffRole(user.role)
          ) {
            return false;
          }
          if (query.search) {
            const needle = query.search.toLowerCase();
            const loc = (doc.location ?? {}) as { label?: string };
            const haystack = `${String(doc.title ?? "")} ${String(
              doc.description ?? ""
            )} ${String(doc.brand ?? "")} ${String(
              loc.label ?? ""
            )}`.toLowerCase();
            if (!haystack.includes(needle)) return false;
          }
          return true;
        })
        .map((doc) => sanitizeReportForViewer(doc, type, user.uid, user.role));
    };

    const results: Array<Record<string, unknown>> = [];
    if (query.type === "lost" || query.type === "all") {
      results.push(...(await fetchCollection("lostReports", "lost")));
    }
    if (query.type === "found" || query.type === "all") {
      results.push(...(await fetchCollection("foundReports", "found")));
    }

    results.sort(
      (a, b) =>
        new Date(String(b.createdAt)).getTime() -
        new Date(String(a.createdAt)).getTime()
    );

    const hasMore = results.length > pageLimit;
    const pageItems = results.slice(0, pageLimit);
    const nextCursor =
      hasMore && pageItems.length > 0
        ? String(pageItems[pageItems.length - 1].createdAt)
        : null;

    return NextResponse.json({
      reports: pageItems,
      count: pageItems.length,
      hasMore,
      nextCursor,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { analyzeReportWithAgents } from "@/lib/server/ai/pipeline";
import { handleApiError, isStaffRole, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { nowTimestamp } from "@/lib/server/security";
import { CATEGORY_ENUM } from "@/lib/server/validation";

const analyzeRequestSchema = z.object({
  reportId: z.string().trim().min(1).max(120).optional(),
  reportType: z.enum(["lost", "found"]).optional(),
  title: z.string().trim().min(2).max(140).optional(),
  description: z.string().trim().min(5).max(2000).optional(),
  category: CATEGORY_ENUM.optional(),
  color: z.string().trim().max(100).optional(),
  brand: z.string().trim().max(80).optional(),
  imageUrls: z.array(z.string().trim().min(1)).max(3).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    enforceRateLimit({
      key: `ai:analyze:${user.uid}`,
      maxRequests: 15,
      windowMs: 60_000,
    });

    const body = await req.json();
    const parsed = analyzeRequestSchema.parse(body);

    // Mode A: Analyze an existing Firestore report & persist aiAnalysis
    if (parsed.reportId && parsed.reportType) {
      const col =
        parsed.reportType === "lost" ? "lostReports" : "foundReports";
      const docRef = getAdminDb().collection(col).doc(parsed.reportId);
      const snap = await docRef.get();
      if (!snap.exists) {
        throw new ApiError(404, "REPORT_NOT_FOUND", "Report not found.");
      }

      const data = snap.data() as Record<string, unknown>;
      if (data.reporterId !== user.uid && !isStaffRole(user.role)) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "Not authorized to analyze this report."
        );
      }

      const { aiAnalysis } = await analyzeReportWithAgents({
        title: String(data.title ?? ""),
        description: String(data.description ?? ""),
        category: data.category as z.infer<typeof CATEGORY_ENUM>,
        color: data.color ? String(data.color) : undefined,
        brand: data.brand ? String(data.brand) : undefined,
        privateDetails:
          parsed.reportType === "lost"
            ? String(data.additionalIdentifyingInfo ?? "")
            : String(data.hiddenVerificationTrait ?? ""),
        imageUrls: Array.isArray(data.imageUrls)
          ? (data.imageUrls as string[])
          : [],
      });

      await docRef.update({
        aiAnalysis,
        updatedAt: nowTimestamp(),
      });

      return NextResponse.json({ aiAnalysis, persisted: true });
    }

    // Mode B: Analyze draft inputs before submission
    if (!parsed.title || !parsed.description || !parsed.category) {
      throw new ApiError(
        400,
        "MISSING_FIELDS",
        "Provide either (reportId + reportType) or (title + description + category)."
      );
    }

    const { aiAnalysis } = await analyzeRequestSchemaResult(parsed);
    return NextResponse.json({ aiAnalysis, persisted: false });
  } catch (error) {
    return handleApiError(error);
  }
}

async function analyzeRequestSchemaResult(
  parsed: z.infer<typeof analyzeRequestSchema>
) {
  return analyzeReportWithAgents({
    title: parsed.title!,
    description: parsed.description!,
    category: parsed.category!,
    color: parsed.color,
    brand: parsed.brand,
    imageUrls: parsed.imageUrls ?? [],
  });
}

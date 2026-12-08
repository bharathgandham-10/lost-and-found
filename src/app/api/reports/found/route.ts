import { NextResponse, type NextRequest } from "next/server";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { createReportAndOrchestrate } from "@/lib/server/report-service";
import { createFoundReportSchema } from "@/lib/server/validation";

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = await req.json();
    const parsed = createFoundReportSchema.parse(body);

    const result = await createReportAndOrchestrate(user, {
      type: "found",
      title: parsed.title,
      category: parsed.category,
      description: parsed.description,
      color: parsed.color,
      brand: parsed.brand,
      location: parsed.location,
      eventTimestamp: parsed.eventTimestamp,
      custodyType: parsed.custodyType,
      venueName: parsed.venueName,
      hiddenVerificationTrait: parsed.hiddenVerificationTrait,
      imageUrls: parsed.imageUrls,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

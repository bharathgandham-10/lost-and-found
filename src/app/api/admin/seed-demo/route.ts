import { NextResponse, type NextRequest } from "next/server";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { seedDemoCollections } from "@/lib/server/demo-seed";
import { getServerEnv } from "@/lib/server/env";
import { ApiError } from "@/lib/server/firebase-admin";

export async function POST(req: NextRequest) {
  try {
    const env = getServerEnv();
    if (!env.allowDemoSeed) {
      throw new ApiError(
        403,
        "DEMO_SEED_DISABLED",
        "Demo seeding is disabled. Set ALLOW_DEMO_SEED=true only in non-production environments."
      );
    }

    await requireAuth(req, ["admin"]);
    const result = await seedDemoCollections();
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { geocodeAddressWithGoogleMaps } from "@/lib/server/maps";
import { enforceRateLimit } from "@/lib/server/rate-limit";

const geocodeSchema = z.object({
  address: z.string().trim().min(3).max(200),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    enforceRateLimit({
      key: `maps:geocode:${user.uid}`,
      maxRequests: 30,
      windowMs: 60_000,
    });

    const body = await req.json();
    const parsed = geocodeSchema.parse(body);

    const place = await geocodeAddressWithGoogleMaps(parsed.address);
    return NextResponse.json({ place });
  } catch (error) {
    return handleApiError(error);
  }
}

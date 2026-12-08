import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import {
  calculateProximityWithGoogleMaps,
  obfuscateApproximateLocation,
} from "@/lib/server/maps";
import { enforceRateLimit } from "@/lib/server/rate-limit";

const proximitySchema = z.object({
  origin: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  destination: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  approximateDestinationRadiusMeters: z
    .number()
    .min(100)
    .max(2000)
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    enforceRateLimit({
      key: `maps:proximity:${user.uid}`,
      maxRequests: 30,
      windowMs: 60_000,
    });

    const body = await req.json();
    const parsed = proximitySchema.parse(body);

    const proximity = await calculateProximityWithGoogleMaps(
      parsed.origin,
      parsed.destination
    );

    const approximateDestination = parsed.approximateDestinationRadiusMeters
      ? obfuscateApproximateLocation({
          lat: parsed.destination.lat,
          lng: parsed.destination.lng,
          radiusMeters: parsed.approximateDestinationRadiusMeters,
        })
      : null;

    return NextResponse.json({ proximity, approximateDestination });
  } catch (error) {
    return handleApiError(error);
  }
}

import "server-only";

import {
  haversineMeters as haversineDistanceMeters,
  obfuscateApproximateLocation,
} from "@/lib/geo";
import { TtlCache } from "@/lib/server/ai/cache";
import { getServerEnv } from "@/lib/server/env";
import { ApiError } from "@/lib/server/firebase-admin";

export { haversineDistanceMeters, obfuscateApproximateLocation };

export interface GeocodedPlace {
  lat: number;
  lng: number;
  formattedAddress: string;
  placeId: string;
}

export interface ProximityResult {
  straightLineMeters: number;
  walkingDistanceMeters: number;
  walkingDurationSeconds: number | null;
  source: "google_distance_matrix" | "haversine_fallback";
}

const geocodeCache = new TtlCache<GeocodedPlace>({
  maxEntries: 250,
  defaultTtlMs: 30 * 60_000,
});
const proximityCache = new TtlCache<ProximityResult>({
  maxEntries: 400,
  defaultTtlMs: 15 * 60_000,
});

export async function geocodeAddressWithGoogleMaps(
  address: string,
  fetchFn: typeof fetch = fetch
): Promise<GeocodedPlace> {
  const apiKey = getServerEnv().googleMapsServerApiKey;
  if (!apiKey) {
    throw new ApiError(
      503,
      "MAPS_NOT_CONFIGURED",
      "GOOGLE_MAPS_SERVER_API_KEY is not configured in server environment variables."
    );
  }

  const cacheKey = address.trim().toLowerCase();
  const cached = geocodeCache.get(cacheKey);
  if (cached && fetchFn === fetch) {
    return cached;
  }

  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("address", address);
  url.searchParams.set("key", apiKey);

  const res = await fetchFn(url.toString(), { method: "GET" });
  if (!res.ok) {
    throw new ApiError(
      502,
      "MAPS_UPSTREAM_ERROR",
      `Google Geocoding API returned HTTP ${res.status}.`
    );
  }

  const data = (await res.json()) as {
    status: string;
    error_message?: string;
    results?: Array<{
      formatted_address: string;
      place_id: string;
      geometry: { location: { lat: number; lng: number } };
    }>;
  };

  if (data.status === "ZERO_RESULTS" || !data.results?.length) {
    throw new ApiError(
      404,
      "LOCATION_NOT_FOUND",
      "No matching location found for the provided address."
    );
  }

  if (data.status !== "OK") {
    throw new ApiError(
      502,
      "MAPS_GEOCODE_FAILED",
      data.error_message ?? `Google Geocoding API error: ${data.status}`
    );
  }

  const top = data.results[0];
  const result: GeocodedPlace = {
    lat: top.geometry.location.lat,
    lng: top.geometry.location.lng,
    formattedAddress: top.formatted_address,
    placeId: top.place_id,
  };
  geocodeCache.set(cacheKey, result);
  return result;
}

export async function calculateProximityWithGoogleMaps(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number },
  fetchFn: typeof fetch = fetch
): Promise<ProximityResult> {
  const straightLineMeters = haversineDistanceMeters(origin, destination);
  const apiKey = getServerEnv().googleMapsServerApiKey;

  if (!apiKey) {
    return {
      straightLineMeters,
      walkingDistanceMeters: straightLineMeters,
      walkingDurationSeconds: null,
      source: "haversine_fallback",
    };
  }

  const cacheKey = `${origin.lat.toFixed(4)},${origin.lng.toFixed(4)}->${destination.lat.toFixed(4)},${destination.lng.toFixed(4)}`;
  const cached = proximityCache.get(cacheKey);
  if (cached && fetchFn === fetch) {
    return cached;
  }

  try {
    const url = new URL(
      "https://maps.googleapis.com/maps/api/distancematrix/json"
    );
    url.searchParams.set("origins", `${origin.lat},${origin.lng}`);
    url.searchParams.set("destinations", `${destination.lat},${destination.lng}`);
    url.searchParams.set("mode", "walking");
    url.searchParams.set("key", apiKey);

    const res = await fetchFn(url.toString(), { method: "GET" });
    if (!res.ok) {
      return {
        straightLineMeters,
        walkingDistanceMeters: straightLineMeters,
        walkingDurationSeconds: null,
        source: "haversine_fallback",
      };
    }

    const data = (await res.json()) as {
      status: string;
      rows?: Array<{
        elements?: Array<{
          status: string;
          distance?: { value: number };
          duration?: { value: number };
        }>;
      }>;
    };

    const element = data.rows?.[0]?.elements?.[0];
    if (
      data.status === "OK" &&
      element?.status === "OK" &&
      element.distance?.value !== undefined
    ) {
      const result: ProximityResult = {
        straightLineMeters,
        walkingDistanceMeters: element.distance.value,
        walkingDurationSeconds: element.duration?.value ?? null,
        source: "google_distance_matrix",
      };
      proximityCache.set(cacheKey, result);
      return result;
    }
  } catch {
    // Graceful fallback to Haversine geodesic distance on transient errors
  }

  return {
    straightLineMeters,
    walkingDistanceMeters: straightLineMeters,
    walkingDurationSeconds: null,
    source: "haversine_fallback",
  };
}

export interface Coordinates {
  lat: number;
  lng: number;
}

/**
 * Computes great-circle distance in whole meters using the Haversine formula.
 */
export function haversineMeters(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return Math.round(2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)}m away`;
  return `${(meters / 1000).toFixed(1)}km away`;
}

/**
 * Privacy-preserving location approximation:
 * Snaps exact coordinates onto an approximate grid (~radiusMeters, minimum 100m)
 * so unverified claimants never receive exact finder pin coordinates.
 */
export function obfuscateApproximateLocation(params: {
  lat: number;
  lng: number;
  radiusMeters: number;
}): { lat: number; lng: number; radiusMeters: number } {
  const effectiveRadius = Math.max(100, params.radiusMeters);
  const latStep = effectiveRadius / 111_111;
  const lngStep =
    effectiveRadius /
    (111_111 * Math.max(0.2, Math.cos((params.lat * Math.PI) / 180)));

  return {
    lat: Number((Math.round(params.lat / latStep) * latStep).toFixed(4)),
    lng: Number((Math.round(params.lng / lngStep) * lngStep).toFixed(4)),
    radiusMeters: effectiveRadius,
  };
}

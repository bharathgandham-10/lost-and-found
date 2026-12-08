"use client";

import React, { useEffect, useRef } from "react";
import { MapPin } from "lucide-react";
import {
  isGoogleMapsBrowserConfigured,
  loadGoogleMapsBrowser,
} from "@/lib/maps/google-maps-loader";
import { formatDistance, haversineMeters } from "@/lib/utils";
import type { GeoLocation } from "@/types";

interface MatchLocationMapProps {
  lostLocation: GeoLocation;
  foundLocation: GeoLocation;
  isVerified: boolean;
}

export function MatchLocationMap({
  lostLocation,
  foundLocation,
  isVerified,
}: MatchLocationMapProps) {
  const mapElRef = useRef<HTMLDivElement>(null);
  const distMeters = haversineMeters(
    lostLocation.lat,
    lostLocation.lng,
    foundLocation.lat,
    foundLocation.lng
  );

  useEffect(() => {
    let active = true;
    if (!isGoogleMapsBrowserConfigured()) return;

    void loadGoogleMapsBrowser().then((google) => {
      if (!active || !google?.maps || !mapElRef.current) return;

      const center = {
        lat: (lostLocation.lat + foundLocation.lat) / 2,
        lng: (lostLocation.lng + foundLocation.lng) / 2,
      };
      const map = new google.maps.Map(mapElRef.current, {
        center,
        zoom: 16,
        mapTypeControl: false,
        streetViewControl: false,
      });

      new google.maps.Circle({
        map,
        center: { lat: lostLocation.lat, lng: lostLocation.lng },
        radius: Math.max(80, lostLocation.radiusMeters),
        fillColor: "#e11d48",
        fillOpacity: 0.16,
        strokeColor: "#be123c",
        strokeWeight: 1.5,
      });

      // Approximate found zone only until ownership is verified
      new google.maps.Circle({
        map,
        center: { lat: foundLocation.lat, lng: foundLocation.lng },
        radius: isVerified ? 40 : Math.max(120, foundLocation.radiusMeters),
        fillColor: "#0891b2",
        fillOpacity: 0.18,
        strokeColor: "#0e7490",
        strokeWeight: 1.5,
      });

      if (isVerified) {
        new google.maps.Marker({
          position: { lat: foundLocation.lat, lng: foundLocation.lng },
          map,
          title: foundLocation.label,
        });
      }
    });

    return () => {
      active = false;
    };
  }, [lostLocation, foundLocation, isVerified]);

  if (!isGoogleMapsBrowserConfigured()) {
    return (
      <div className="flex items-center justify-between rounded-xl border border-border bg-slate-50 px-3 py-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="size-3.5 text-primary" />
          Approximate zones: {lostLocation.building ?? lostLocation.label} ↔{" "}
          {foundLocation.building ?? "Found Zone"}
        </span>
        <span className="font-semibold text-foreground">
          {formatDistance(distMeters)}
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div
        ref={mapElRef}
        aria-label="Lost and found approximate proximity map"
        className="h-36 w-full overflow-hidden rounded-xl border border-border bg-slate-100"
      />
      <p className="text-[11px] text-muted-foreground">
        Rose circle: Last seen zone · Cyan circle:{" "}
        {isVerified
          ? "Verified pickup area"
          : "Approximate found zone (exact pin hidden until verified)"}{" "}
        · {formatDistance(distMeters)}
      </p>
    </div>
  );
}

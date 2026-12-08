"use client";

import React, { useEffect, useRef, useState } from "react";
import { Compass, MapPin, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CAMPUS_LOCATIONS } from "@/lib/constants";
import {
  isGoogleMapsBrowserConfigured,
  loadGoogleMapsBrowser,
} from "@/lib/maps/google-maps-loader";
import { cn } from "@/lib/utils";
import type { GeoLocation } from "@/types";

interface LocationPickerProps {
  value: GeoLocation;
  onChange: (location: GeoLocation) => void;
  label: string;
  showRadius?: boolean;
}

export function LocationPicker({
  value,
  onChange,
  label,
  showRadius = true,
}: LocationPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const autocompleteRef = useRef<HTMLInputElement>(null);
  const mapRef = useRef<{ panTo: (p: { lat: number; lng: number }) => void } | null>(null);
  const markerRef = useRef<{ setPosition: (p: { lat: number; lng: number }) => void } | null>(null);
  const circleRef = useRef<{
    setCenter: (p: { lat: number; lng: number }) => void;
    setRadius: (r: number) => void;
  } | null>(null);
  const latestValueRef = useRef(value);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    latestValueRef.current = value;
    onChangeRef.current = onChange;
  }, [value, onChange]);

  const [mapsReady, setMapsReady] = useState(false);

  useEffect(() => {
    let active = true;
    if (!isGoogleMapsBrowserConfigured()) return;

    void loadGoogleMapsBrowser().then((google) => {
      if (!active || !google?.maps || !mapContainerRef.current) return;

      const center = {
        lat: latestValueRef.current.lat,
        lng: latestValueRef.current.lng,
      };
      const map = new google.maps.Map(mapContainerRef.current, {
        center,
        zoom: 16,
        mapTypeControl: false,
        streetViewControl: false,
      });

      const marker = new google.maps.Marker({
        position: center,
        map,
        draggable: true,
        title: "Selected location",
      });

      const circle = new google.maps.Circle({
        map,
        center,
        radius: latestValueRef.current.radiusMeters,
        fillColor: "#4f46e5",
        fillOpacity: 0.16,
        strokeColor: "#4338ca",
        strokeOpacity: 0.7,
        strokeWeight: 1.5,
      });

      map.addListener("click", (e) => {
        if (!e.latLng) return;
        const nextPos = { lat: e.latLng.lat(), lng: e.latLng.lng() };
        marker.setPosition(nextPos);
        circle.setCenter(nextPos);
        onChangeRef.current({
          ...latestValueRef.current,
          lat: Number(nextPos.lat.toFixed(6)),
          lng: Number(nextPos.lng.toFixed(6)),
        });
      });

      marker.addListener("dragend", () => {
        const pos = marker.getPosition();
        if (!pos) return;
        const nextPos = { lat: pos.lat(), lng: pos.lng() };
        circle.setCenter(nextPos);
        onChangeRef.current({
          ...latestValueRef.current,
          lat: Number(nextPos.lat.toFixed(6)),
          lng: Number(nextPos.lng.toFixed(6)),
        });
      });

      if (google.maps.places && autocompleteRef.current) {
        const ac = new google.maps.places.Autocomplete(autocompleteRef.current, {
          fields: ["place_id", "formatted_address", "name", "geometry"],
        });
        ac.addListener("place_changed", () => {
          const place = ac.getPlace();
          const loc = place.geometry?.location;
          if (!loc) return;
          const nextPos = { lat: loc.lat(), lng: loc.lng() };
          map.panTo(nextPos);
          marker.setPosition(nextPos);
          circle.setCenter(nextPos);
          onChangeRef.current({
            ...latestValueRef.current,
            lat: Number(nextPos.lat.toFixed(6)),
            lng: Number(nextPos.lng.toFixed(6)),
            placeId: place.place_id,
            label: place.name || place.formatted_address || latestValueRef.current.label,
          });
        });
      }

      mapRef.current = map;
      markerRef.current = marker;
      circleRef.current = circle;
      setMapsReady(true);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!mapsReady) return;
    const pos = { lat: value.lat, lng: value.lng };
    mapRef.current?.panTo(pos);
    markerRef.current?.setPosition(pos);
    circleRef.current?.setCenter(pos);
    circleRef.current?.setRadius(value.radiusMeters);
  }, [mapsReady, value.lat, value.lng, value.radiusMeters]);

  const selectPreset = (preset: (typeof CAMPUS_LOCATIONS)[number]) => {
    onChange({
      ...value,
      lat: preset.lat,
      lng: preset.lng,
      label: preset.label,
      building: preset.building,
      placeId: preset.placeId,
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor="location-label">{label}</Label>
        <Badge variant="cyan" className="text-[11px]">
          <Compass className="size-3" />
          {mapsReady
            ? "Google Maps Platform Connected"
            : "Campus Coordinate Picker"}
        </Badge>
      </div>

      {isGoogleMapsBrowserConfigured() && (
        <div className="space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
            <Input
              ref={autocompleteRef}
              aria-label="Search place with Google Places Autocomplete"
              placeholder="Search campus building or place via Google Maps..."
              className="pl-9"
            />
          </div>
          <div
            ref={mapContainerRef}
            aria-label="Interactive Google Map location selector"
            className="h-56 w-full overflow-hidden rounded-xl border border-border bg-slate-100"
          />
        </div>
      )}

      {/* Quick campus landmark pins */}
      <div className="rounded-xl border border-border bg-gradient-to-br from-slate-50 via-indigo-50/40 to-cyan-50/40 p-3">
        <div className="mb-2.5 flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {mapsReady
              ? "Click the map, search Places, or choose a campus landmark"
              : "Select a campus landmark pin or refine coordinates below"}
          </span>
          <span className="font-mono text-[11px]">
            {value.lat.toFixed(4)}, {value.lng.toFixed(4)}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {CAMPUS_LOCATIONS.map((loc) => {
            const selected = value.placeId === loc.placeId;
            return (
              <button
                key={loc.placeId}
                type="button"
                onClick={() => selectPreset(loc)}
                className={cn(
                  "flex items-start gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-all cursor-pointer",
                  selected
                    ? "border-primary bg-white text-foreground shadow-xs ring-1 ring-primary"
                    : "border-border/80 bg-white/70 text-muted-foreground hover:bg-white hover:text-foreground"
                )}
              >
                <MapPin
                  className={cn(
                    "mt-0.5 size-3.5 shrink-0",
                    selected ? "text-primary" : "text-slate-400"
                  )}
                />
                <span className="font-medium leading-snug">{loc.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2 space-y-1.5">
          <Label
            htmlFor="location-label"
            className="text-xs text-muted-foreground"
          >
            Exact room, floor, or landmark note
          </Label>
          <Input
            id="location-label"
            value={value.label}
            onChange={(e) => onChange({ ...value, label: e.target.value })}
            placeholder="e.g., Main Library 2nd floor window desk"
            required
          />
        </div>

        {showRadius && (
          <div className="space-y-1.5">
            <Label
              htmlFor="location-radius"
              className="text-xs text-muted-foreground"
            >
              Approximate zone ({value.radiusMeters}m)
            </Label>
            <input
              id="location-radius"
              type="range"
              min={50}
              max={500}
              step={25}
              value={value.radiusMeters}
              onChange={(e) =>
                onChange({ ...value, radiusMeters: Number(e.target.value) })
              }
              className="mt-2 h-2 w-full cursor-pointer accent-indigo-700"
            />
          </div>
        )}
      </div>
    </div>
  );
}

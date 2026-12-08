"use client";

import React from "react";
import { Compass, MapPin } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { CAMPUS_LOCATIONS } from "@/lib/constants";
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
          Campus Geo-Pin Active
        </Badge>
      </div>

      {/* Interactive campus zone selector (Maps Platform ready) */}
      <div className="rounded-xl border border-border bg-gradient-to-br from-slate-50 via-indigo-50/40 to-cyan-50/40 p-3">
        <div className="mb-2.5 flex items-center justify-between text-xs text-muted-foreground">
          <span>Select a campus landmark pin or refine details below</span>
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
          <Label htmlFor="location-label" className="text-xs text-muted-foreground">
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
            <Label htmlFor="location-radius" className="text-xs text-muted-foreground">
              Search radius ({value.radiusMeters}m)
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

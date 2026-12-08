"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Eye, Lock, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { MatchLocationMap } from "@/components/shared/match-location-map";
import { CategoryBadge, MatchStatusBadge } from "@/components/shared/status-badges";
import { formatDateTime, formatDistance, haversineMeters } from "@/lib/utils";
import type { ItemReport, MatchCandidate } from "@/types";

interface MatchComparisonCardProps {
  match: MatchCandidate;
  lost: ItemReport;
  found: ItemReport;
  isFocused: boolean;
}

export const MatchComparisonCard = React.memo(function MatchComparisonCard({
  match,
  lost,
  found,
  isFocused,
}: MatchComparisonCardProps) {
  const isVerifiedOrRecovered =
    match.status === "verified" || match.status === "recovered";
  const distMeters = haversineMeters(
    lost.location.lat,
    lost.location.lng,
    found.location.lat,
    found.location.lng
  );

  return (
    <Card
      className={isFocused ? "border-primary ring-2 ring-indigo-100" : ""}
    >
      <CardHeader className="border-b border-border bg-slate-50/60">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <MatchStatusBadge status={match.status} />
            <CategoryBadge category={lost.category} />
            <Badge variant="outline">{formatDistance(distMeters)}</Badge>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              AI Similarity Heuristic
            </span>
            <Badge
              variant={
                match.score >= 85
                  ? "emerald"
                  : match.score >= 70
                    ? "indigo"
                    : "amber"
              }
              className="px-3 py-1 text-sm font-bold"
            >
              {match.score}%
            </Badge>
          </div>
        </div>
        <CardTitle className="pt-2 text-lg">
          {lost.title} ↔ {found.title}
        </CardTitle>
        <CardDescription>
          Matched {formatDateTime(match.createdAt)} ·{" "}
          {found.custodyType === "venue_desk"
            ? `Held at ${found.venueName}`
            : "Held safely by campus finder"}
        </CardDescription>
      </CardHeader>

      <CardContent className="grid gap-6 p-6 lg:grid-cols-12">
        {/* Side-by-Side Image Comparison */}
        <div className="space-y-3 lg:col-span-6">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Side-by-Side Image Comparison
            </p>
            {!isVerifiedOrRecovered && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
                <Lock className="size-3" aria-hidden="true" />
                Secret traits hidden until verified
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="overflow-hidden rounded-xl border border-border bg-white">
              <div className="border-b border-border bg-rose-50/70 px-3 py-1.5 text-xs font-semibold text-rose-800">
                Your Lost Item
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lost.imageUrls[0] ?? "/items/navy-bottle.svg"}
                alt={`Lost item: ${lost.title}`}
                className="h-44 w-full object-cover"
              />
              <div className="space-y-1 p-3 text-xs">
                <p className="font-semibold text-foreground">{lost.title}</p>
                <p className="flex items-center gap-1 text-muted-foreground">
                  <MapPin className="size-3 shrink-0" aria-hidden="true" />
                  {lost.location.label}
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-white">
              <div className="flex items-center justify-between border-b border-border bg-cyan-50/70 px-3 py-1.5 text-xs font-semibold text-cyan-900">
                <span>Found Candidate</span>
                {isVerifiedOrRecovered ? (
                  <CheckCircle2
                    className="size-3.5 text-emerald-700"
                    aria-hidden="true"
                  />
                ) : (
                  <Eye className="size-3.5 text-cyan-800" aria-hidden="true" />
                )}
              </div>
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={found.imageUrls[0] ?? "/items/navy-bottle-found.svg"}
                  alt={`Found item candidate: ${found.title}`}
                  className={`h-44 w-full object-cover transition-all ${
                    isVerifiedOrRecovered ? "" : "blur-[2px]"
                  }`}
                />
                {!isVerifiedOrRecovered && (
                  <span className="absolute bottom-2 right-2 rounded-md bg-slate-900/85 px-2 py-0.5 text-[10px] font-medium text-white">
                    Privacy Protected Preview
                  </span>
                )}
              </div>
              <div className="space-y-1 p-3 text-xs">
                <p className="font-semibold text-foreground">{found.title}</p>
                <p className="flex items-center gap-1 text-muted-foreground">
                  <MapPin className="size-3 shrink-0" aria-hidden="true" />
                  {isVerifiedOrRecovered
                    ? found.location.label
                    : `${found.location.building ?? "Campus"} (Approximate Zone)`}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Confidence Breakdown & Explanation */}
        <div className="flex flex-col justify-between space-y-5 lg:col-span-6">
          <div className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              4-Axis Similarity Breakdown
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5 rounded-xl border border-border p-3">
                <div className="flex justify-between text-xs font-medium">
                  <span>Visual Match</span>
                  <span>{match.scoreBreakdown.visual}%</span>
                </div>
                <Progress
                  value={match.scoreBreakdown.visual}
                  aria-label={`Visual match ${match.scoreBreakdown.visual}%`}
                />
              </div>

              <div className="space-y-1.5 rounded-xl border border-border p-3">
                <div className="flex justify-between text-xs font-medium">
                  <span>Description Semantics</span>
                  <span>{match.scoreBreakdown.semantic}%</span>
                </div>
                <Progress
                  value={match.scoreBreakdown.semantic}
                  aria-label={`Description semantics ${match.scoreBreakdown.semantic}%`}
                />
              </div>

              <div className="space-y-1.5 rounded-xl border border-border p-3">
                <div className="flex justify-between text-xs font-medium">
                  <span>Spatial Proximity</span>
                  <span>{match.scoreBreakdown.spatial}%</span>
                </div>
                <Progress
                  value={match.scoreBreakdown.spatial}
                  aria-label={`Spatial proximity ${match.scoreBreakdown.spatial}%`}
                />
              </div>

              <div className="space-y-1.5 rounded-xl border border-border p-3">
                <div className="flex justify-between text-xs font-medium">
                  <span>Time Causality</span>
                  <span>{match.scoreBreakdown.temporal}%</span>
                </div>
                <Progress
                  value={match.scoreBreakdown.temporal}
                  aria-label={`Time causality ${match.scoreBreakdown.temporal}%`}
                />
              </div>
            </div>

            <div className="space-y-2 rounded-xl bg-indigo-50/60 p-4">
              <p className="text-xs font-semibold text-indigo-950">
                Why the AI Detective Matched These
              </p>
              <ul className="space-y-1.5 text-xs text-indigo-950/90">
                {match.rationale.map((reason, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 size-3.5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </div>

            <MatchLocationMap
              lostLocation={lost.location}
              foundLocation={found.location}
              isVerified={isVerifiedOrRecovered}
            />
          </div>

          <div className="flex flex-col gap-2.5 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs text-muted-foreground">
              {match.status === "recovered"
                ? "Item successfully returned to owner."
                : isVerifiedOrRecovered
                  ? "Ownership verified. Proceed to recovery pickup."
                  : "Pass private verification to unlock exact handoff."}
            </span>
            <Button asChild>
              <Link href={`/verify?match=${match.id}`}>
                {isVerifiedOrRecovered
                  ? "View Recovery Pass"
                  : "Verify Ownership"}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
});

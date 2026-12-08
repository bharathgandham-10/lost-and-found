"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  Lock,
  MapPin,
  Radar,
  Search,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDetective } from "@/components/providers/detective-provider";
import { DashboardSkeleton } from "@/components/shared/dashboard-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import {
  CategoryBadge,
  MatchStatusBadge,
} from "@/components/shared/status-badges";
import { formatDateTime, formatDistance, haversineMeters } from "@/lib/utils";

function MatchesContent() {
  const searchParams = useSearchParams();
  const focusedMatchId = searchParams.get("match");
  const { isHydrated, items, matches } = useDetective();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const itemMap = useMemo(
    () => new Map(items.map((i) => [i.id, i])),
    [items]
  );

  const filteredMatches = useMemo(() => {
    return [...matches]
      .sort((a, b) => {
        if (focusedMatchId && a.id === focusedMatchId) return -1;
        if (focusedMatchId && b.id === focusedMatchId) return 1;
        return b.score - a.score;
      })
      .filter((m) => {
        if (statusFilter !== "all" && m.status !== statusFilter) return false;
        if (!query.trim()) return true;
        const lost = itemMap.get(m.lostItemId);
        const found = itemMap.get(m.foundItemId);
        const haystack = `${lost?.title ?? ""} ${found?.title ?? ""} ${
          lost?.location.label ?? ""
        } ${found?.location.label ?? ""}`.toLowerCase();
        return haystack.includes(query.toLowerCase());
      });
  }, [matches, focusedMatchId, statusFilter, query, itemMap]);

  if (!isHydrated) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge variant="indigo" className="mb-2">
            <Radar className="size-3" />
            Matching Agent Results
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            AI Match Results &amp; Similarity Evidence
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Compare visual attributes, spatial distance, and timeline
            consistency before initiating blind ownership verification.
          </p>
        </div>

        <Button asChild variant="outline">
          <Link href="/report/lost">
            <Search className="size-4" />
            Report Another Item
          </Link>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
          <Input
            aria-label="Search matches by item or campus building"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by item name or campus building..."
            className="pl-9"
          />
        </div>
        <div className="w-full sm:w-56">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger aria-label="Filter by match status">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Match Statuses</SelectItem>
              <SelectItem value="suggested">New Matches</SelectItem>
              <SelectItem value="verification_in_progress">
                Verifying
              </SelectItem>
              <SelectItem value="verified">Ownership Verified</SelectItem>
              <SelectItem value="needs_staff_review">Staff Review</SelectItem>
              <SelectItem value="recovered">Recovered</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Match Cards */}
      {filteredMatches.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No matches match your filter"
          description="Try clearing the search query or submit a new lost/found report so the AI Matching Agent can scan the campus index."
          actionLabel="Clear Filters"
          onAction={() => {
            setQuery("");
            setStatusFilter("all");
          }}
        />
      ) : (
        <div className="space-y-6">
          {filteredMatches.map((match) => {
            const lost = itemMap.get(match.lostItemId);
            const found = itemMap.get(match.foundItemId);
            if (!lost || !found) return null;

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
                key={match.id}
                className={
                  focusedMatchId === match.id
                    ? "border-primary ring-2 ring-indigo-100"
                    : ""
                }
              >
                <CardHeader className="border-b border-border bg-slate-50/60">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div className="flex flex-wrap items-center gap-2">
                      <MatchStatusBadge status={match.status} />
                      <CategoryBadge category={lost.category} />
                      <Badge variant="outline">
                        {formatDistance(distMeters)}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        AI Match Confidence
                      </span>
                      <Badge
                        variant={
                          match.score >= 85
                            ? "emerald"
                            : match.score >= 70
                              ? "indigo"
                              : "amber"
                        }
                        className="text-sm font-bold px-3 py-1"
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
                          <Lock className="size-3" />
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
                          <p className="font-semibold text-foreground">
                            {lost.title}
                          </p>
                          <p className="flex items-center gap-1 text-muted-foreground">
                            <MapPin className="size-3 shrink-0" />
                            {lost.location.label}
                          </p>
                        </div>
                      </div>

                      <div className="overflow-hidden rounded-xl border border-border bg-white">
                        <div className="flex items-center justify-between border-b border-border bg-cyan-50/70 px-3 py-1.5 text-xs font-semibold text-cyan-800">
                          <span>Found Candidate</span>
                          {isVerifiedOrRecovered ? (
                            <CheckCircle2 className="size-3.5 text-emerald-700" />
                          ) : (
                            <Eye className="size-3.5 text-cyan-700" />
                          )}
                        </div>
                        <div className="relative">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={
                              found.imageUrls[0] ??
                              "/items/navy-bottle-found.svg"
                            }
                            alt={`Found item candidate: ${found.title}`}
                            className={`h-44 w-full object-cover transition-all ${
                              isVerifiedOrRecovered ? "" : "blur-[2px]"
                            }`}
                          />
                          {!isVerifiedOrRecovered && (
                            <span className="absolute bottom-2 right-2 rounded-md bg-slate-900/80 px-2 py-0.5 text-[10px] font-medium text-white">
                              Privacy Protected Preview
                            </span>
                          )}
                        </div>
                        <div className="space-y-1 p-3 text-xs">
                          <p className="font-semibold text-foreground">
                            {found.title}
                          </p>
                          <p className="flex items-center gap-1 text-muted-foreground">
                            <MapPin className="size-3 shrink-0" />
                            {found.location.label}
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
                          <Progress value={match.scoreBreakdown.visual} />
                        </div>

                        <div className="space-y-1.5 rounded-xl border border-border p-3">
                          <div className="flex justify-between text-xs font-medium">
                            <span>Description Semantics</span>
                            <span>{match.scoreBreakdown.semantic}%</span>
                          </div>
                          <Progress value={match.scoreBreakdown.semantic} />
                        </div>

                        <div className="space-y-1.5 rounded-xl border border-border p-3">
                          <div className="flex justify-between text-xs font-medium">
                            <span>Spatial Proximity</span>
                            <span>{match.scoreBreakdown.spatial}%</span>
                          </div>
                          <Progress value={match.scoreBreakdown.spatial} />
                        </div>

                        <div className="space-y-1.5 rounded-xl border border-border p-3">
                          <div className="flex justify-between text-xs font-medium">
                            <span>Time Causality</span>
                            <span>{match.scoreBreakdown.temporal}%</span>
                          </div>
                          <Progress value={match.scoreBreakdown.temporal} />
                        </div>
                      </div>

                      <div className="space-y-2 rounded-xl bg-indigo-50/60 p-4">
                        <p className="text-xs font-semibold text-indigo-950">
                          Why the AI Detective Matched These
                        </p>
                        <ul className="space-y-1.5 text-xs text-indigo-950/85">
                          {match.rationale.map((reason, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" />
                              <span>{reason}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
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
                          <ArrowRight className="size-4" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function MatchesPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Suspense fallback={<DashboardSkeleton />}>
        <MatchesContent />
      </Suspense>
    </div>
  );
}

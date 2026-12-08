"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Radar, Search, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MatchComparisonCard } from "@/components/matches/match-comparison-card";
import { useDetective } from "@/components/providers/detective-provider";
import { DashboardSkeleton } from "@/components/shared/dashboard-skeleton";
import { EmptyState } from "@/components/shared/empty-state";

const PAGE_SIZE = 6;

function MatchesContent() {
  const searchParams = useSearchParams();
  const focusedMatchId = searchParams.get("match");
  const { isHydrated, items, matches } = useDetective();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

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

  const visibleMatches = filteredMatches.slice(0, visibleCount);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge variant="indigo" className="mb-2">
            <Radar className="size-3" aria-hidden="true" />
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
            <Search className="size-4" aria-hidden="true" />
            Report Another Item
          </Link>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            aria-label="Search matches by item or campus building"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder="Filter by item name or campus building..."
            className="pl-9"
          />
        </div>
        <div className="w-full sm:w-56">
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v);
              setVisibleCount(PAGE_SIZE);
            }}
          >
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

      <p className="text-xs text-muted-foreground" aria-live="polite">
        Showing {visibleMatches.length} of {filteredMatches.length} match
        candidate{filteredMatches.length === 1 ? "" : "s"}.
      </p>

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
          {visibleMatches.map((match) => {
            const lost = itemMap.get(match.lostItemId);
            const found = itemMap.get(match.foundItemId);
            if (!lost || !found) return null;

            return (
              <MatchComparisonCard
                key={match.id}
                match={match}
                lost={lost}
                found={found}
                isFocused={focusedMatchId === match.id}
              />
            );
          })}

          {filteredMatches.length > visibleMatches.length && (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              >
                Load More Matches ({filteredMatches.length - visibleMatches.length}{" "}
                remaining)
              </Button>
            </div>
          )}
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

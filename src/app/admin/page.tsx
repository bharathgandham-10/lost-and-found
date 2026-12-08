"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  Archive,
  CheckCircle2,
  Flag,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDetective } from "@/components/providers/detective-provider";
import { DashboardSkeleton } from "@/components/shared/dashboard-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import {
  CategoryBadge,
  ItemStatusBadge,
  MatchStatusBadge,
  RecoveryStatusBadge,
} from "@/components/shared/status-badges";
import { formatRelativeTime } from "@/lib/utils";

export default function AdminDashboardPage() {
  const {
    isHydrated,
    items,
    matches,
    adminUpdateMatchDecision,
    adminUpdateItemStatus,
  } = useDetective();

  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "lost" | "found">("all");
  const [visibleCount, setVisibleCount] = useState(10);
  const [actionToast, setActionToast] = useState<string | null>(null);

  const itemMap = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items]
  );

  const filteredReports = useMemo(() => {
    return items.filter((item) => {
      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (!searchQuery.trim()) return true;
      const text = `${item.title} ${item.reporterName} ${item.location.label} ${item.category}`.toLowerCase();
      return text.includes(searchQuery.toLowerCase());
    });
  }, [items, typeFilter, searchQuery]);

  const pendingVerificationMatches = useMemo(
    () =>
      matches.filter(
        (m) =>
          m.status === "needs_staff_review" ||
          m.status === "verification_in_progress" ||
          m.status === "suggested"
      ),
    [matches]
  );

  const confirmedMatches = useMemo(
    () => matches.filter((m) => m.status === "verified"),
    [matches]
  );

  const recoveredItems = useMemo(
    () => items.filter((i) => i.status === "recovered"),
    [items]
  );

  const suspiciousReports = useMemo(
    () =>
      items.filter(
        (i) => i.status === "flagged" || i.suspiciousFlag?.flagged
      ),
    [items]
  );

  if (!isHydrated) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <DashboardSkeleton />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge variant="indigo" className="mb-2">
            <ShieldCheck className="size-3" />
            Campus Staff &amp; Moderation Console
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Admin Operations Dashboard
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor all campus lost &amp; found reports, adjudicate escalated
            verifications, track confirmed matches, and inspect suspicious
            activity.
          </p>
        </div>

        <Button asChild variant="outline">
          <Link href="/matches">View Public Match Board</Link>
        </Button>
      </div>

      <div aria-live="polite">
        {actionToast && (
          <Alert variant="success">
            <CheckCircle2 className="size-4 text-emerald-700" aria-hidden="true" />
            <div>
              <AlertTitle>Moderation Action Applied</AlertTitle>
              <AlertDescription>{actionToast}</AlertDescription>
            </div>
          </Alert>
        )}
      </div>

      {/* Admin KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>All Item Reports</CardDescription>
            <CardTitle className="text-2xl">{items.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {items.filter((i) => i.type === "lost").length} lost ·{" "}
            {items.filter((i) => i.type === "found").length} found
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Pending Verification</CardDescription>
            <CardTitle className="text-2xl">
              {pendingVerificationMatches.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-amber-700 font-medium">
            {
              matches.filter((m) => m.status === "needs_staff_review").length
            }{" "}
            escalated to staff
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Confirmed Matches</CardDescription>
            <CardTitle className="text-2xl">
              {confirmedMatches.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-emerald-700 font-medium">
            Ready for or awaiting pickup
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Recovered Items</CardDescription>
            <CardTitle className="text-2xl">{recoveredItems.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Closed with handoff verification
          </CardContent>
        </Card>

        <Card className="border-rose-200/80">
          <CardHeader className="pb-2">
            <CardDescription>Suspicious Reports</CardDescription>
            <CardTitle className="text-2xl text-rose-700">
              {suspiciousReports.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-rose-700">
            Requires integrity check
          </CardContent>
        </Card>
      </div>

      {/* Operations Tabs */}
      <Tabs defaultValue="all" className="space-y-6">
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="all">
            All Item Reports ({items.length})
          </TabsTrigger>
          <TabsTrigger value="pending">
            Pending Verification ({pendingVerificationMatches.length})
          </TabsTrigger>
          <TabsTrigger value="confirmed">
            Confirmed Matches ({confirmedMatches.length})
          </TabsTrigger>
          <TabsTrigger value="recovered">
            Recovered Items ({recoveredItems.length})
          </TabsTrigger>
          <TabsTrigger value="suspicious">
            Suspicious Reports ({suspiciousReports.length})
          </TabsTrigger>
        </TabsList>

        {/* 1. All Item Reports */}
        <TabsContent value="all" className="space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-white p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
              <Input
                aria-label="Search all reports"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by title, reporter, building, or category..."
                className="pl-9"
              />
            </div>
            <div className="w-full sm:w-44">
              <Select
                value={typeFilter}
                onValueChange={(v) =>
                  setTypeFilter(v as "all" | "lost" | "found")
                }
              >
                <SelectTrigger aria-label="Filter report type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Lost &amp; Found</SelectItem>
                  <SelectItem value="lost">Lost Only</SelectItem>
                  <SelectItem value="found">Found Only</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Reporter</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredReports.slice(0, visibleCount).map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.imageUrls[0] ?? "/items/navy-bottle.svg"}
                          alt={item.title}
                          className="size-10 rounded-lg object-cover border border-border"
                        />
                        <div>
                          <p className="font-medium text-foreground">
                            {item.title}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <CategoryBadge category={item.category} />
                            <span className="text-xs text-muted-foreground">
                              {formatRelativeTime(item.createdAt)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={item.type === "lost" ? "rose" : "cyan"}
                        className="capitalize"
                      >
                        {item.type}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <p className="text-xs font-medium text-foreground">
                        {item.reporterName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.reporterEmail}
                      </p>
                    </TableCell>
                    <TableCell className="max-w-[200px] truncate text-xs text-muted-foreground">
                      {item.location.label}
                    </TableCell>
                    <TableCell>
                      <ItemStatusBadge status={item.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        {item.status !== "flagged" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              adminUpdateItemStatus(
                                item.id,
                                "flagged",
                                "Manually flagged by staff for additional verification."
                              );
                              setActionToast(
                                `Flagged "${item.title}" for review.`
                              );
                            }}
                          >
                            <Flag className="size-3.5 text-rose-600" />
                            Flag
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              adminUpdateItemStatus(item.id, "open");
                              setActionToast(
                                `Cleared flag on "${item.title}".`
                              );
                            }}
                          >
                            Restore
                          </Button>
                        )}
                        {item.status !== "archived" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              adminUpdateItemStatus(item.id, "archived");
                              setActionToast(`Archived "${item.title}".`);
                            }}
                          >
                            <Archive className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {filteredReports.length > visibleCount && (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setVisibleCount((c) => c + 10)}
              >
                Load More Reports ({filteredReports.length - visibleCount} remaining)
              </Button>
            </div>
          )}
        </TabsContent>

        {/* 2. Pending Verification */}
        <TabsContent value="pending" className="space-y-4">
          {pendingVerificationMatches.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title="No pending verification reviews"
              description="All escalated and in-progress verification claims have been resolved."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {pendingVerificationMatches.map((match) => {
                const lost = itemMap.get(match.lostItemId);
                const found = itemMap.get(match.foundItemId);
                return (
                  <Card key={match.id}>
                    <CardHeader>
                      <div className="flex items-center justify-between gap-2">
                        <MatchStatusBadge status={match.status} />
                        <Badge variant="indigo">{match.score}% AI Score</Badge>
                      </div>
                      <CardTitle className="pt-2 text-base">
                        {lost?.title ?? "Lost Item"} ↔{" "}
                        {found?.title ?? "Found Item"}
                      </CardTitle>
                      <CardDescription>
                        Claimant: {lost?.reporterName} · Finder:{" "}
                        {found?.reporterName}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {match.verification?.reasoning && (
                        <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-950">
                          {match.verification.reasoning}
                        </p>
                      )}
                      {found?.additionalIdentifyingInfo && (
                        <div className="rounded-lg border border-border bg-slate-50 p-3 text-xs">
                          <p className="font-semibold text-foreground">
                            Private Found Trait (Staff Eyes Only):
                          </p>
                          <p className="mt-1 text-muted-foreground">
                            {found.additionalIdentifyingInfo}
                          </p>
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="emerald"
                          onClick={() => {
                            adminUpdateMatchDecision(match.id, "verified");
                            setActionToast(
                              `Approved ownership verification for ${lost?.title ?? match.id}.`
                            );
                          }}
                        >
                          <CheckCircle2 className="size-3.5" />
                          Approve Ownership
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            adminUpdateMatchDecision(match.id, "rejected");
                            setActionToast(
                              `Rejected claim on ${found?.title ?? match.id}.`
                            );
                          }}
                        >
                          <XCircle className="size-3.5" />
                          Reject Claim
                        </Button>
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/verify?match=${match.id}`}>
                            Open Case
                          </Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* 3. Confirmed Matches */}
        <TabsContent value="confirmed" className="space-y-4">
          {confirmedMatches.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="No confirmed matches awaiting pickup"
              description="Verified matches appear here while owners schedule or complete campus desk pickup."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {confirmedMatches.map((match) => {
                const lost = itemMap.get(match.lostItemId);
                const found = itemMap.get(match.foundItemId);
                return (
                  <Card key={match.id} className="border-emerald-200">
                    <CardHeader>
                      <div className="flex items-center justify-between gap-2">
                        <MatchStatusBadge status={match.status} />
                        {match.recovery && (
                          <RecoveryStatusBadge status={match.recovery.status} />
                        )}
                      </div>
                      <CardTitle className="pt-2 text-base">
                        {lost?.title} ↔ {found?.title}
                      </CardTitle>
                      <CardDescription>
                        {match.recovery?.meetingLocation ??
                          "Awaiting pickup schedule"}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {match.recovery?.handoffCode
                          ? `Code: ${match.recovery.handoffCode}`
                          : "No code issued yet"}
                      </span>
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/verify?match=${match.id}`}>
                          Manage Handoff
                        </Link>
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* 4. Recovered Items */}
        <TabsContent value="recovered" className="space-y-4">
          {recoveredItems.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No recovered items recorded yet"
              description="Completed handoffs automatically close both lost and found records as recovered."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {recoveredItems.map((item) => (
                <Card key={item.id}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <ItemStatusBadge status={item.status} />
                      <CategoryBadge category={item.category} />
                    </div>
                    <CardTitle className="pt-2 text-base">
                      {item.title}
                    </CardTitle>
                    <CardDescription>
                      {item.location.label} · Reported by {item.reporterName}
                    </CardDescription>
                  </CardHeader>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* 5. Suspicious Reports */}
        <TabsContent value="suspicious" className="space-y-4">
          {suspiciousReports.length === 0 ? (
            <EmptyState
              icon={ShieldAlert}
              title="No suspicious reports detected"
              description="Automated anti-fraud checks and staff flags will surface questionable submissions here."
            />
          ) : (
            <div className="space-y-4">
              {suspiciousReports.map((item) => (
                <Card key={item.id} className="border-rose-200 bg-rose-50/30">
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="rose">
                        <AlertOctagon className="size-3" />
                        Suspicious Activity Flag
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        Reporter: {item.reporterName} ({item.reporterEmail})
                      </span>
                    </div>
                    <CardTitle className="pt-2 text-base">
                      {item.title}
                    </CardTitle>
                    <CardDescription>{item.location.label}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="rounded-lg border border-rose-200 bg-white p-3 text-xs text-rose-900">
                      {item.suspiciousFlag?.reason ??
                        "Flagged for manual moderation."}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          adminUpdateItemStatus(item.id, "open");
                          setActionToast(
                            `Cleared suspicious flag and restored "${item.title}".`
                          );
                        }}
                      >
                        Clear Flag &amp; Restore
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={() => {
                          adminUpdateItemStatus(item.id, "archived");
                          setActionToast(
                            `Archived suspicious report "${item.title}".`
                          );
                        }}
                      >
                        Archive &amp; Remove from Search
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

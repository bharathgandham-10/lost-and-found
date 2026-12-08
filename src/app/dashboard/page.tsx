"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  KeyRound,
  MapPin,
  PackageCheck,
  PackageSearch,
  Search,
  Sparkles,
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
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDetective } from "@/components/providers/detective-provider";
import { DashboardSkeleton } from "@/components/shared/dashboard-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { PushNotificationsToggle } from "@/components/shared/push-notifications-toggle";
import {
  CategoryBadge,
  ItemStatusBadge,
  MatchStatusBadge,
  RecoveryStatusBadge,
} from "@/components/shared/status-badges";
import { formatDateTime, formatRelativeTime } from "@/lib/utils";

export default function UserDashboardPage() {
  const {
    isHydrated,
    currentUser,
    items,
    matches,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    archiveUserItem,
  } = useDetective();

  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const myLostReports = useMemo(
    () =>
      items.filter(
        (i) => i.type === "lost" && i.reporterId === currentUser.uid
      ),
    [items, currentUser.uid]
  );

  const myFoundReports = useMemo(
    () =>
      items.filter(
        (i) => i.type === "found" && i.reporterId === currentUser.uid
      ),
    [items, currentUser.uid]
  );

  const myMatches = useMemo(
    () =>
      matches.filter(
        (m) =>
          m.lostUserId === currentUser.uid || m.foundUserId === currentUser.uid
      ),
    [matches, currentUser.uid]
  );

  const activeRecoveries = useMemo(
    () => myMatches.filter((m) => Boolean(m.recovery)),
    [myMatches]
  );

  const itemMap = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items]
  );

  const handleArchive = (itemId: string, title: string) => {
    archiveUserItem(itemId);
    setStatusFeedback(`Archived "${title}".`);
  };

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
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Personal Recovery Hub
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Welcome back, {currentUser.name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track your lost &amp; found submissions, review AI matches, and
            coordinate verified handoffs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button asChild variant="outline">
            <Link href="/report/found">
              <Sparkles className="size-4 text-cyan-700" />
              Report Found
            </Link>
          </Button>
          <Button asChild>
            <Link href="/report/lost">
              <Search className="size-4" />
              Report Lost
            </Link>
          </Button>
        </div>
      </div>

      {statusFeedback && (
        <Alert variant="success">
          <CheckCircle2 className="size-4 text-emerald-700" />
          <div>
            <AlertTitle>Report Updated</AlertTitle>
            <AlertDescription>{statusFeedback}</AlertDescription>
          </div>
        </Alert>
      )}

      {/* KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>My Lost Reports</CardDescription>
            <CardTitle className="text-3xl">{myLostReports.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {myLostReports.filter((i) => i.status === "matched").length} with
              active AI candidates
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>My Found Reports</CardDescription>
            <CardTitle className="text-3xl">{myFoundReports.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Helping reunite campus belongings
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Potential AI Matches</CardDescription>
            <CardTitle className="text-3xl">{myMatches.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <Link
              href="/matches"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Inspect match breakdown <ArrowRight className="size-3" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Recovery &amp; Alerts</CardDescription>
            <CardTitle className="text-3xl">{activeRecoveries.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {unreadCount} unread notifications
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Workspace Tabs */}
      <Tabs defaultValue="lost" className="space-y-6">
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="lost">
            My Lost Reports ({myLostReports.length})
          </TabsTrigger>
          <TabsTrigger value="found">
            My Found Reports ({myFoundReports.length})
          </TabsTrigger>
          <TabsTrigger value="matches">
            Potential Matches ({myMatches.length})
          </TabsTrigger>
          <TabsTrigger value="recovery">
            Recovery Status ({activeRecoveries.length})
          </TabsTrigger>
        </TabsList>

        {/* Lost Reports Tab */}
        <TabsContent value="lost" className="space-y-4">
          {myLostReports.length === 0 ? (
            <EmptyState
              icon={PackageSearch}
              title="No lost reports yet"
              description="Submit a lost item report with a photo, campus pin, and identifying details so our AI agents can start scanning found submissions."
              actionLabel="Report Lost Item"
              actionHref="/report/lost"
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {myLostReports.map((item) => {
                const relatedMatch = myMatches.find(
                  (m) => m.lostItemId === item.id
                );
                return (
                  <Card key={item.id} className="overflow-hidden">
                    <div className="flex flex-col sm:flex-row">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.imageUrls[0] ?? "/items/navy-bottle.svg"}
                        alt={item.title}
                        className="h-40 w-full object-cover sm:h-auto sm:w-40"
                      />
                      <div className="flex flex-1 flex-col justify-between p-5">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <ItemStatusBadge status={item.status} />
                            <CategoryBadge category={item.category} />
                          </div>
                          <h3 className="text-base font-semibold text-foreground">
                            {item.title}
                          </h3>
                          <p className="line-clamp-2 text-xs text-muted-foreground">
                            {item.description}
                          </p>
                          <p className="flex items-center gap-1.5 text-xs text-slate-600">
                            <MapPin className="size-3.5 text-primary" />
                            {item.location.label}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Last seen: {formatDateTime(item.eventTimestamp)}
                          </p>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t border-border">
                          {relatedMatch ? (
                            <Button asChild size="sm">
                              <Link href={`/matches?match=${relatedMatch.id}`}>
                                View {relatedMatch.score}% Match
                              </Link>
                            </Button>
                          ) : (
                            <Button asChild size="sm" variant="outline">
                              <Link href="/matches">Check Matches</Link>
                            </Button>
                          )}
                          {item.status !== "archived" &&
                            item.status !== "recovered" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  handleArchive(item.id, item.title)
                                }
                              >
                                <Archive className="size-3.5" />
                                Archive
                              </Button>
                            )}
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Found Reports Tab */}
        <TabsContent value="found" className="space-y-4">
          {myFoundReports.length === 0 ? (
            <EmptyState
              icon={PackageCheck}
              title="No found items submitted"
              description="Found something on campus? Upload a photo and location pin—we keep sensitive traits private so only the true owner can claim it."
              actionLabel="Report Found Item"
              actionHref="/report/found"
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {myFoundReports.map((item) => (
                <Card key={item.id} className="overflow-hidden">
                  <div className="flex flex-col sm:flex-row">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.imageUrls[0] ?? "/items/leather-wallet.svg"}
                      alt={item.title}
                      className="h-40 w-full object-cover sm:h-auto sm:w-40"
                    />
                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <ItemStatusBadge status={item.status} />
                          <Badge variant="outline">
                            {item.custodyType === "venue_desk"
                              ? "At Campus Desk"
                              : "Finder Held"}
                          </Badge>
                        </div>
                        <h3 className="text-base font-semibold text-foreground">
                          {item.title}
                        </h3>
                        <p className="line-clamp-2 text-xs text-muted-foreground">
                          {item.description}
                        </p>
                        <p className="flex items-center gap-1.5 text-xs text-slate-600">
                          <MapPin className="size-3.5 text-cyan-700" />
                          {item.location.label}
                        </p>
                      </div>
                      <div className="mt-4 flex items-center gap-2 border-t border-border pt-3">
                        <Button asChild size="sm" variant="outline">
                          <Link href="/matches">View Linked Matches</Link>
                        </Button>
                        {item.status !== "archived" &&
                          item.status !== "recovered" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => handleArchive(item.id, item.title)}
                            >
                              <Archive className="size-3.5" />
                              Close
                            </Button>
                          )}
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Potential Matches Tab */}
        <TabsContent value="matches" className="space-y-4">
          {myMatches.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="No potential matches yet"
              description="As soon as a matching lost or found report is indexed nearby, our Matching Agent will score it and notify you here."
              actionLabel="Browse AI Match Results"
              actionHref="/matches"
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {myMatches.map((match) => {
                const lost = itemMap.get(match.lostItemId);
                const found = itemMap.get(match.foundItemId);
                return (
                  <Card key={match.id}>
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between gap-2">
                        <MatchStatusBadge status={match.status} />
                        <Badge variant="indigo">{match.score}% Match</Badge>
                      </div>
                      <CardTitle className="pt-2 text-base">
                        {lost?.title ?? "Lost Item"} ↔{" "}
                        {found?.title ?? "Found Item"}
                      </CardTitle>
                      <CardDescription>
                        {found?.location.label ?? "Campus location"}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs font-medium">
                          <span>AI Confidence</span>
                          <span>{match.score}%</span>
                        </div>
                        <Progress value={match.score} />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {match.rationale[0]}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/matches?match=${match.id}`}>
                            Compare Items
                          </Link>
                        </Button>
                        <Button asChild size="sm">
                          <Link href={`/verify?match=${match.id}`}>
                            {match.status === "verified" ||
                            match.status === "recovered"
                              ? "Recovery Details"
                              : "Verify Ownership"}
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

        {/* Recovery Status Tab */}
        <TabsContent value="recovery" className="space-y-4">
          {activeRecoveries.length === 0 ? (
            <EmptyState
              icon={KeyRound}
              title="No active recoveries scheduled"
              description="Once you pass private ownership verification for a match, your pickup location and single-use handoff code appear here."
              actionLabel="Go to Verification"
              actionHref="/verify"
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {activeRecoveries.map((match) => {
                const lost = itemMap.get(match.lostItemId);
                const rec = match.recovery!;
                return (
                  <Card key={match.id} className="border-emerald-200/80">
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between gap-2">
                        <RecoveryStatusBadge status={rec.status} />
                        {rec.handoffCode && (
                          <span className="rounded-md bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white">
                            Code: {rec.handoffCode}
                          </span>
                        )}
                      </div>
                      <CardTitle className="pt-2 text-base">
                        {lost?.title ?? "Verified Belonging"}
                      </CardTitle>
                      <CardDescription>{rec.meetingLocation}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {rec.scheduledWindowLabel && (
                        <p className="text-xs font-medium text-foreground">
                          Window: {rec.scheduledWindowLabel}
                        </p>
                      )}
                      <Button asChild size="sm">
                        <Link href={`/verify?match=${match.id}`}>
                          Manage Pickup &amp; Handoff
                        </Link>
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Notifications Panel */}
      <section id="notifications" className="scroll-mt-24">
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-xl bg-indigo-50 text-primary">
                <Bell className="size-4" />
              </div>
              <div>
                <CardTitle className="text-base">
                  Notifications &amp; Agent Alerts
                </CardTitle>
                <CardDescription>
                  Delivered via Firebase Cloud Messaging &amp; in-app feed
                </CardDescription>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <PushNotificationsToggle />
              {unreadCount > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={markAllNotificationsRead}
                >
                  <CheckCheck className="size-4" />
                  Mark all read
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {notifications.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                You are all caught up. No alerts right now.
              </p>
            ) : (
              notifications.map((notif) => (
                <div
                  key={notif.id}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors sm:flex-row sm:items-center ${
                    notif.read
                      ? "border-border bg-white"
                      : "border-indigo-200 bg-indigo-50/50"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {!notif.read && (
                        <span className="size-2 rounded-full bg-primary" />
                      )}
                      <p className="text-sm font-semibold text-foreground">
                        {notif.title}
                      </p>
                      <span className="text-xs text-muted-foreground">
                        · {formatRelativeTime(notif.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {notif.body}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {!notif.read && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => markNotificationRead(notif.id)}
                      >
                        Mark read
                      </Button>
                    )}
                    <Button asChild size="sm" variant="outline">
                      <Link
                        href={notif.linkUrl}
                        onClick={() => markNotificationRead(notif.id)}
                      >
                        Open
                        <ArrowRight className="size-3.5" />
                      </Link>
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

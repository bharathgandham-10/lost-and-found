"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  KeyRound,
  Loader2,
  LockKeyhole,
  MapPin,
  ShieldCheck,
  ShieldX,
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useDetective } from "@/components/providers/detective-provider";
import { DashboardSkeleton } from "@/components/shared/dashboard-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import {
  MatchStatusBadge,
  RecoveryStatusBadge,
  VerificationBadge,
} from "@/components/shared/status-badges";
import { SAFE_HANDOFF_VENUES } from "@/lib/constants";

function VerifyContent() {
  const searchParams = useSearchParams();
  const initialMatchParam = searchParams.get("match");
  const {
    isHydrated,
    items,
    matches,
    submitVerificationAnswers,
    scheduleRecovery,
    confirmOwnerReceipt,
    completeRecovery,
  } = useDetective();

  const [userSelectedMatchId, setUserSelectedMatchId] = useState<string | null>(
    null
  );
  const [draftAnswersByMatch, setDraftAnswersByMatch] = useState<
    Record<string, Record<string, string>>
  >({});
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<{
    type: "success" | "warning" | "error";
    title: string;
    message: string;
  } | null>(null);

  const [handoffMode, setHandoffMode] = useState<"venue_desk" | "safe_meetup">(
    "venue_desk"
  );
  const [meetingLocation, setMeetingLocation] = useState(
    SAFE_HANDOFF_VENUES[0].name
  );
  const [windowLabel, setWindowLabel] = useState("Today, 2:00 PM – 4:30 PM");
  const [isScheduling, setIsScheduling] = useState(false);

  const [handoffCodeInput, setHandoffCodeInput] = useState("");
  const [isCompleting, setIsCompleting] = useState(false);
  const [handoffFeedback, setHandoffFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const itemMap = useMemo(
    () => new Map(items.map((i) => [i.id, i])),
    [items]
  );

  const activeMatch = useMemo(() => {
    if (userSelectedMatchId) {
      const picked = matches.find((m) => m.id === userSelectedMatchId);
      if (picked) return picked;
    }
    if (initialMatchParam) {
      const fromParam = matches.find((m) => m.id === initialMatchParam);
      if (fromParam) return fromParam;
    }
    return matches[0];
  }, [matches, userSelectedMatchId, initialMatchParam]);

  const answers = useMemo(() => {
    if (!activeMatch) return {};
    return (
      draftAnswersByMatch[activeMatch.id] ??
      activeMatch.verification?.submittedAnswers ??
      {}
    );
  }, [activeMatch, draftAnswersByMatch]);

  const handleSelectMatch = (matchId: string) => {
    setUserSelectedMatchId(matchId);
    setVerifyFeedback(null);
    setHandoffFeedback(null);
  };

  if (!isHydrated) {
    return <DashboardSkeleton />;
  }

  if (!activeMatch) {
    return (
      <EmptyState
        icon={LockKeyhole}
        title="No matched cases awaiting verification"
        description="Once the Matching Agent pairs a lost report with a found submission, private ownership questions will appear here."
        actionLabel="View AI Matches"
        actionHref="/matches"
      />
    );
  }

  const lostItem = itemMap.get(activeMatch.lostItemId);
  const foundItem = itemMap.get(activeMatch.foundItemId);
  const verification = activeMatch.verification;
  const recovery = activeMatch.recovery;
  const isLocked =
    verification?.decision === "verified" ||
    verification?.decision === "needs_staff_review" ||
    activeMatch.status === "recovered";

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyFeedback(null);
    const questions = verification?.questions ?? [];
    const missing = questions.some((q) => !(answers[q.id] ?? "").trim());
    if (missing) {
      setVerifyFeedback({
        type: "error",
        title: "Incomplete answers",
        message: "Please answer every ownership verification question.",
      });
      return;
    }

    setIsVerifying(true);
    try {
      const res = await submitVerificationAnswers(activeMatch.id, answers);
      if (res.decision === "verified") {
        setVerifyFeedback({
          type: "success",
          title: `Ownership Verified (${res.confidence}% confidence)`,
          message: res.reasoning,
        });
      } else if (res.decision === "needs_staff_review") {
        setVerifyFeedback({
          type: "warning",
          title: "Escalated to Campus Desk Staff",
          message: res.reasoning,
        });
      } else {
        setVerifyFeedback({
          type: "error",
          title: "Verification Did Not Pass",
          message: res.reasoning,
        });
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleScheduleRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsScheduling(true);
    try {
      await scheduleRecovery(activeMatch.id, {
        handoffMode,
        meetingLocation,
        scheduledWindowLabel: windowLabel,
      });
    } finally {
      setIsScheduling(false);
    }
  };

  const handleCompleteRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setHandoffFeedback(null);
    setIsCompleting(true);
    try {
      const result = await completeRecovery(activeMatch.id, handoffCodeInput);
      setHandoffFeedback(result);
    } finally {
      setIsCompleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge variant="indigo" className="mb-2">
            <LockKeyhole className="size-3" />
            Agents 4 &amp; 6 · Verification &amp; Recovery
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Ownership Verification &amp; Safe Recovery
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Answer blind ownership questions derived from hidden found-item
            traits to unlock pickup scheduling and your handoff code.
          </p>
        </div>

        <div className="w-full sm:w-80">
          <Label htmlFor="match-selector" className="text-xs text-muted-foreground">
            Active Match Case
          </Label>
          <Select value={activeMatch.id} onValueChange={handleSelectMatch}>
            <SelectTrigger id="match-selector" className="mt-1 bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {matches.map((m) => {
                const l = itemMap.get(m.lostItemId);
                return (
                  <SelectItem key={m.id} value={m.id}>
                    {l?.title ?? m.id} ({m.score}%)
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Match Header Summary */}
      <Card>
        <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <MatchStatusBadge status={activeMatch.status} />
              {verification && (
                <VerificationBadge decision={verification.decision} />
              )}
              {recovery && <RecoveryStatusBadge status={recovery.status} />}
            </div>
            <h2 className="pt-1 text-lg font-semibold text-foreground">
              {lostItem?.title ?? "Lost Item"} ↔ {foundItem?.title ?? "Found Item"}
            </h2>
            <p className="text-xs text-muted-foreground">
              {foundItem?.location.label} · Attempt{" "}
              {verification?.attemptCount ?? 0} of{" "}
              {verification?.maxAttempts ?? 2}
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href={`/matches?match=${activeMatch.id}`}>
              Back to Match Comparison
            </Link>
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Private Ownership Questions */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="size-5 text-primary" />
                Private Ownership Questions
              </CardTitle>
              {verification && verification.confidence > 0 && (
                <Badge variant="outline">
                  Confidence: {verification.confidence}%
                </Badge>
              )}
            </div>
            <CardDescription>
              Questions are generated from private found-item attributes. Answers
              are graded semantically by the Verification Agent.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            {verifyFeedback && (
              <Alert
                variant={
                  verifyFeedback.type === "success"
                    ? "success"
                    : verifyFeedback.type === "warning"
                      ? "warning"
                      : "destructive"
                }
              >
                {verifyFeedback.type === "success" ? (
                  <CheckCircle2 className="size-4 text-emerald-700" />
                ) : verifyFeedback.type === "warning" ? (
                  <AlertTriangle className="size-4 text-amber-700" />
                ) : (
                  <ShieldX className="size-4 text-rose-700" />
                )}
                <div>
                  <AlertTitle>{verifyFeedback.title}</AlertTitle>
                  <AlertDescription>{verifyFeedback.message}</AlertDescription>
                </div>
              </Alert>
            )}

            {verification?.reasoning && !verifyFeedback && (
              <Alert
                variant={
                  verification.decision === "verified"
                    ? "success"
                    : verification.decision === "needs_staff_review"
                      ? "warning"
                      : "info"
                }
              >
                <ShieldCheck className="size-4" />
                <div>
                  <AlertTitle>Verification Status</AlertTitle>
                  <AlertDescription>{verification.reasoning}</AlertDescription>
                </div>
              </Alert>
            )}

            <form onSubmit={handleVerifySubmit} className="space-y-4">
              {(verification?.questions ?? []).map((q, idx) => (
                <div
                  key={q.id}
                  className="space-y-2 rounded-xl border border-border bg-slate-50/60 p-4"
                >
                  <Label htmlFor={`verify-${q.id}`} className="leading-snug">
                    Question {idx + 1}: {q.prompt}
                  </Label>
                  {q.hint && (
                    <p className="text-xs text-muted-foreground">
                      Tip: {q.hint}
                    </p>
                  )}
                  <Textarea
                    id={`verify-${q.id}`}
                    value={answers[q.id] ?? ""}
                    disabled={isLocked}
                    onChange={(e) =>
                      setDraftAnswersByMatch((prev) => ({
                        ...prev,
                        [activeMatch.id]: {
                          ...(prev[activeMatch.id] ?? answers),
                          [q.id]: e.target.value,
                        },
                      }))
                    }
                    placeholder="Enter specific identifying details..."
                    className="bg-white"
                  />
                </div>
              ))}

              {!isLocked && (
                <Button type="submit" disabled={isVerifying} className="w-full">
                  {isVerifying ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Grading Answers with Verification Agent...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="size-4" />
                      Submit Verification Answers
                    </>
                  )}
                </Button>
              )}
            </form>
          </CardContent>
        </Card>

        {/* Right: Secure Verification Status & Next Steps for Recovery */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="size-5 text-emerald-700" />
              Next Steps for Recovery
            </CardTitle>
            <CardDescription>
              Managed by the Recovery Coordination Agent once ownership is
              verified.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            {activeMatch.status === "recovered" ? (
              <Alert variant="success">
                <CheckCircle2 className="size-5 text-emerald-700" />
                <div>
                  <AlertTitle>Belonging Successfully Recovered</AlertTitle>
                  <AlertDescription>
                    Physical handoff was verified with code{" "}
                    <strong className="font-mono">
                      {recovery?.handoffCode}
                    </strong>{" "}
                    at {recovery?.meetingLocation}. Both reports are closed.
                  </AlertDescription>
                </div>
              </Alert>
            ) : verification?.decision === "needs_staff_review" ? (
              <Alert variant="warning">
                <AlertTriangle className="size-4 text-amber-700" />
                <div>
                  <AlertTitle>Awaiting Campus Staff Inspection</AlertTitle>
                  <AlertDescription>
                    Automated answers could not reach threshold within 2
                    attempts. A staff moderator can approve your claim in the{" "}
                    <Link
                      href="/admin"
                      className="font-semibold underline underline-offset-2"
                    >
                      Admin Console
                    </Link>{" "}
                    after checking your campus ID.
                  </AlertDescription>
                </div>
              </Alert>
            ) : verification?.decision !== "verified" ? (
              <div className="rounded-xl border border-dashed border-border bg-slate-50/70 p-6 text-center">
                <LockKeyhole className="mx-auto mb-2 size-8 text-slate-400" />
                <p className="text-sm font-semibold text-foreground">
                  Pickup Scheduling Locked
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Complete the ownership verification questions on the left to
                  unlock staffed campus desk pickup options and your single-use
                  handoff code.
                </p>
              </div>
            ) : (
              <>
                {recovery?.status === "awaiting_schedule" && (
                  <form onSubmit={handleScheduleRecovery} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="handoff-mode">Handoff Preference</Label>
                      <Select
                        value={handoffMode}
                        onValueChange={(v) =>
                          setHandoffMode(v as "venue_desk" | "safe_meetup")
                        }
                      >
                        <SelectTrigger id="handoff-mode">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="venue_desk">
                            Staffed Campus Lost &amp; Found Desk (Recommended)
                          </SelectItem>
                          <SelectItem value="safe_meetup">
                            Safe Public Campus Landmark Meetup
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="meeting-loc">Pickup Location</Label>
                      <Select
                        value={meetingLocation}
                        onValueChange={setMeetingLocation}
                      >
                        <SelectTrigger id="meeting-loc">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {SAFE_HANDOFF_VENUES.map((v) => (
                            <SelectItem key={v.id} value={v.name}>
                              {v.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="pickup-window">
                        Preferred Pickup Window
                      </Label>
                      <Input
                        id="pickup-window"
                        value={windowLabel}
                        onChange={(e) => setWindowLabel(e.target.value)}
                        required
                      />
                    </div>

                    <Button
                      type="submit"
                      variant="emerald"
                      className="w-full"
                      disabled={isScheduling}
                    >
                      {isScheduling ? (
                        <>
                          <Loader2 className="size-4 animate-spin" />
                          Generating Handoff Pass...
                        </>
                      ) : (
                        <>
                          <CalendarClock className="size-4" />
                          Confirm Pickup Schedule
                        </>
                      )}
                    </Button>
                  </form>
                )}

                {recovery?.status === "scheduled" && (
                  <div className="space-y-5">
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-emerald-900">
                          Verified Handoff Pass
                        </span>
                        <Badge variant="emerald">Active</Badge>
                      </div>
                      <div className="rounded-xl bg-slate-900 px-4 py-3 text-center">
                        <p className="text-[11px] uppercase tracking-widest text-slate-400">
                          Present This Code At Pickup
                        </p>
                        <p className="mt-1 font-mono text-2xl font-bold tracking-widest text-white">
                          {recovery.handoffCode}
                        </p>
                      </div>
                      <div className="space-y-1 text-xs text-emerald-950">
                        <p className="flex items-center gap-1.5 font-medium">
                          <MapPin className="size-3.5" />
                          {recovery.meetingLocation}
                        </p>
                        <p className="flex items-center gap-1.5">
                          <CalendarClock className="size-3.5" />
                          {recovery.scheduledWindowLabel}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3 border-t border-border pt-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Dual-Party Recovery Confirmation
                      </p>

                      <div className="flex items-center justify-between rounded-xl border border-border bg-slate-50/70 p-3 text-xs">
                        <div>
                          <p className="font-semibold text-foreground">
                            1. Owner Receipt Confirmation
                          </p>
                          <p className="text-muted-foreground">
                            {recovery.lostPartyConfirmed
                              ? "Owner confirmed receiving item."
                              : "Confirm once you inspect and receive your belonging."}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant={
                            recovery.lostPartyConfirmed ? "outline" : "default"
                          }
                          disabled={Boolean(recovery.lostPartyConfirmed)}
                          onClick={async () => {
                            const res = await confirmOwnerReceipt(
                              activeMatch.id
                            );
                            setHandoffFeedback(res);
                          }}
                        >
                          {recovery.lostPartyConfirmed
                            ? "Confirmed"
                            : "Confirm Receipt"}
                        </Button>
                      </div>

                      <form
                        onSubmit={handleCompleteRecovery}
                        className="space-y-2.5 rounded-xl border border-border bg-slate-50/70 p-3"
                      >
                        <Label htmlFor="complete-code" className="text-xs">
                          2. Desk Staff / Finder: Enter Code to Confirm Handover
                        </Label>
                        <div className="flex gap-2">
                          <Input
                            id="complete-code"
                            value={handoffCodeInput}
                            onChange={(e) => setHandoffCodeInput(e.target.value)}
                            placeholder={recovery.handoffCode ?? "LFD-000"}
                            className="bg-white font-mono uppercase"
                            disabled={Boolean(recovery.foundPartyConfirmed)}
                          />
                          <Button
                            type="submit"
                            disabled={
                              isCompleting ||
                              Boolean(recovery.foundPartyConfirmed)
                            }
                          >
                            {isCompleting ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : recovery.foundPartyConfirmed ? (
                              "Verified"
                            ) : (
                              "Confirm Handover"
                            )}
                          </Button>
                        </div>
                      </form>

                      <div aria-live="polite">
                        {handoffFeedback && (
                          <p
                            role="alert"
                            className={`text-xs font-medium ${
                              handoffFeedback.ok
                                ? "text-emerald-700"
                                : "text-destructive"
                            }`}
                          >
                            {handoffFeedback.message}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Suspense fallback={<DashboardSkeleton />}>
        <VerifyContent />
      </Suspense>
    </div>
  );
}

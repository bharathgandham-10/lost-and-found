"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  Eye,
  FileSearch,
  LockKeyhole,
  MapPin,
  Radar,
  ScanSearch,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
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
import { Progress } from "@/components/ui/progress";
import { useDetective } from "@/components/providers/detective-provider";
import { RECOVERY_STORIES } from "@/lib/mock-data";
import { CategoryBadge } from "@/components/shared/status-badges";

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Image & Description Agents",
    description:
      "Upload a quick photo and plain-English note. Gemini Vision extracts brand, color, decals, and wear while redacting visible IDs or serials.",
    icon: Eye,
    badge: "Agents 1 & 2",
  },
  {
    step: "02",
    title: "Geo-Temporal AI Matching",
    description:
      "Our Matching Agent cross-references vector similarity with campus map pins and time causality (found after last-seen) to score true candidates.",
    icon: ScanSearch,
    badge: "Agent 3",
  },
  {
    step: "03",
    title: "Blind Ownership Verification",
    description:
      "Private traits stay hidden from public view. Claimants answer tailored verification questions graded semantically before any pickup details unlock.",
    icon: LockKeyhole,
    badge: "Agent 4",
  },
  {
    step: "04",
    title: "Alerts & Guided Handoff",
    description:
      "Push alerts notify both parties immediately. The Recovery Agent schedules a staffed campus desk slot with a single-use handoff code.",
    icon: BellRing,
    badge: "Agents 5 & 6",
  },
];

export default function LandingPage() {
  const { items, matches } = useDetective();

  const openReports = items.filter(
    (i) => i.status === "open" || i.status === "matched"
  ).length;
  const activeMatches = matches.filter((m) => m.status !== "rejected").length;
  const recoveredTotal =
    142 + items.filter((i) => i.status === "recovered").length;

  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-indigo-50/70 via-white to-slate-50">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8 lg:py-20">
          <div className="space-y-6 lg:col-span-7">
            <Badge variant="indigo" className="px-3 py-1 text-xs">
              <Sparkles className="size-3.5" />
              Powered by Multimodal AI, Maps &amp; Blind Verification
            </Badge>

            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.12]">
              Reuniting campus belongings through{" "}
              <span className="text-primary">AI detective matching</span>.
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Stop digging through fragmented spreadsheets and generic lost-and-found
              bins. <strong>The Lost &amp; Found Detective</strong> connects lost
              reports with found submissions using photo intelligence, natural
              descriptions, timestamps, and campus coordinates—while protecting
              owners with private verification questions.
            </p>

            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
              <Button asChild size="lg" className="shadow-md">
                <Link href="/report/lost">
                  <Search className="size-4" />
                  Report Lost Item
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="bg-white">
                <Link href="/report/found">
                  <Sparkles className="size-4 text-cyan-700" />
                  Report Found Item
                </Link>
              </Button>
              <Button asChild size="lg" variant="ghost">
                <Link href="/dashboard">Open My Dashboard</Link>
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-4 text-emerald-600" />
                Zero public spoilers on found items
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-4 text-indigo-600" />
                Campus building &amp; radius matching
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="size-4 text-cyan-700" />
                Staffed handoff verification codes
              </span>
            </div>
          </div>

          {/* Live Detective Case Snapshot */}
          <div className="lg:col-span-5">
            <Card className="overflow-hidden border-indigo-100 shadow-lg">
              <CardHeader className="border-b border-border bg-slate-900 text-white">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Radar className="size-4 text-indigo-300 animate-pulse-subtle" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-indigo-200">
                      Live Agent Pipeline Preview
                    </span>
                  </div>
                  <Badge className="bg-emerald-500/20 text-emerald-200 border-emerald-400/30">
                    94% Match
                  </Badge>
                </div>
                <CardTitle className="pt-2 text-base text-white">
                  Case #101: Navy Hydro Flask ↔ Dark Blue Bottle
                </CardTitle>
                <CardDescription className="text-slate-300">
                  Main Science Library · 19m apart · +3h time delta
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 p-5">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-border bg-slate-50 p-2.5">
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-rose-700">
                      Lost Report
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/items/navy-bottle.svg"
                      alt="Lost navy insulated bottle illustration"
                      className="h-24 w-full rounded-lg object-cover"
                    />
                    <p className="mt-2 truncate text-xs font-medium">
                      Navy Hydro Flask 32oz
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-slate-50 p-2.5">
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-cyan-700">
                      Found Submission
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/items/navy-bottle-found.svg"
                      alt="Found dark blue bottle illustration"
                      className="h-24 w-full rounded-lg object-cover"
                    />
                    <p className="mt-2 truncate text-xs font-medium">
                      Dark Blue Metal Bottle
                    </p>
                  </div>
                </div>

                <div className="space-y-2 rounded-xl bg-indigo-50/70 p-3 text-xs">
                  <div className="flex items-center justify-between font-semibold text-indigo-950">
                    <span>Composite Match Confidence</span>
                    <span>94 / 100</span>
                  </div>
                  <Progress value={94} />
                  <p className="text-indigo-900/80">
                    Hidden trait check queued: &ldquo;Describe the park sticker near
                    the base.&rdquo;
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <Button asChild variant="outline" size="sm" className="flex-1">
                    <Link href="/matches">Inspect Match</Link>
                  </Button>
                  <Button asChild size="sm" className="flex-1">
                    <Link href="/verify?match=match-101-201">
                      Verify Ownership
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Live Statistics Strip */}
      <section className="border-b border-border bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-8 sm:px-6 lg:grid-cols-4 lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Items Recovered
            </p>
            <p className="mt-1 text-3xl font-bold text-slate-900">
              {recoveredTotal}
            </p>
            <p className="mt-0.5 text-xs text-emerald-700 font-medium inline-flex items-center gap-1">
              <TrendingUp className="size-3.5" /> 89% match-to-pickup rate
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Median Recovery Time
            </p>
            <p className="mt-1 text-3xl font-bold text-slate-900">3.4 hrs</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              From found upload to verified slot
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Active Campus Cases
            </p>
            <p className="mt-1 text-3xl font-bold text-slate-900">
              {openReports}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Indexed with coordinates &amp; embeddings
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              AI Matches Active
            </p>
            <p className="mt-1 text-3xl font-bold text-slate-900">
              {activeMatches}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Protected by blind verification
            </p>
          </div>
        </div>
      </section>

      {/* How the AI Detective Works */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-2">
          <Badge variant="outline" className="bg-white">
            <FileSearch className="size-3.5 text-primary" />6 Specialized AI Agents
          </Badge>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            How The AI Detective Works
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            Every report flows through six focused agents—combining visual
            understanding, spatio-temporal reasoning, and anti-fraud verification.
          </p>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {PIPELINE_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <Card
                key={item.step}
                className="relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex size-10 items-center justify-center rounded-xl bg-indigo-50 text-primary">
                      <Icon className="size-5" />
                    </div>
                    <Badge variant="secondary" className="text-[11px]">
                      {item.badge}
                    </Badge>
                  </div>
                  <CardTitle className="pt-3 text-base">
                    <span className="mr-1.5 font-mono text-xs text-primary">
                      {item.step}.
                    </span>
                    {item.title}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Recent Recovery Stories */}
      <section className="border-t border-border bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Recent Campus Recovery Stories
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Real scenarios solved by combining photo traits, campus pins, and
                private ownership verification.
              </p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/matches">
                Explore Active Matches
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {RECOVERY_STORIES.map((story) => (
              <Card key={story.id} className="flex flex-col justify-between">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CategoryBadge category={story.category} />
                    <Badge variant="emerald">
                      Recovered in {story.timeToRecover}
                    </Badge>
                  </div>
                  <CardTitle className="pt-2 text-base">
                    {story.itemTitle}
                  </CardTitle>
                  <CardDescription className="flex items-center gap-1.5 text-xs">
                    <MapPin className="size-3.5" />
                    {story.locationLabel} · {story.confidenceScore}% AI match
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm italic leading-relaxed text-slate-600">
                    &ldquo;{story.quote}&rdquo;
                  </p>
                  <p className="text-xs font-semibold text-foreground">
                    — {story.ownerLabel}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

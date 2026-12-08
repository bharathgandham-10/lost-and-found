"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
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
import { ImageUploadField } from "@/components/shared/image-upload-field";
import { LocationPicker } from "@/components/shared/location-picker";
import { CAMPUS_LOCATIONS, ITEM_CATEGORIES } from "@/lib/constants";
import type { GeoLocation, ItemCategory, ItemReport, MatchCandidate } from "@/types";

function formatLocalDateTime(offsetHours = 0) {
  const d = new Date(Date.now() - offsetHours * 3600_000);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export default function ReportLostPage() {
  const { submitLostReport } = useDetective();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ItemCategory>("electronics");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("");
  const [brand, setBrand] = useState("");
  const [eventTimestamp, setEventTimestamp] = useState("");
  const [additionalIdentifyingInfo, setAdditionalIdentifyingInfo] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [location, setLocation] = useState<GeoLocation>({
    lat: CAMPUS_LOCATIONS[0].lat,
    lng: CAMPUS_LOCATIONS[0].lng,
    label: CAMPUS_LOCATIONS[0].label,
    building: CAMPUS_LOCATIONS[0].building,
    placeId: CAMPUS_LOCATIONS[0].placeId,
    radiusMeters: 150,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submissionResult, setSubmissionResult] = useState<{
    item: ItemReport;
    newMatches: MatchCandidate[];
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (title.trim().length < 3) {
      setErrorMsg("Please enter a clear item name (at least 3 characters).");
      return;
    }
    if (description.trim().length < 10) {
      setErrorMsg(
        "Please include a short description (at least 10 characters) to help the AI extract features."
      );
      return;
    }
    if (!color.trim()) {
      setErrorMsg("Please specify the primary color(s) of the lost item.");
      return;
    }
    if (!eventTimestamp) {
      setErrorMsg("Please select the approximate date and time last seen.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await submitLostReport({
        title,
        category,
        description,
        color,
        brand,
        location,
        eventTimestamp: new Date(eventTimestamp).toISOString(),
        additionalIdentifyingInfo,
        imageUrls,
      });
      setSubmissionResult(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Unable to submit lost report. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submissionResult) {
    const { item, newMatches } = submissionResult;
    return (
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
        <Alert variant="success">
          <CheckCircle2 className="size-5 text-emerald-700" />
          <div>
            <AlertTitle>Lost Report Indexed by AI Detective</AlertTitle>
            <AlertDescription>
              &ldquo;{item.title}&rdquo; has been processed by the Image
              Intelligence &amp; Description Extraction Agents and added to the
              live campus search index.
            </AlertDescription>
          </div>
        </Alert>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="indigo">
                <Sparkles className="size-3" />
                Agent Scan Summary
              </Badge>
              <Badge variant={newMatches.length > 0 ? "emerald" : "secondary"}>
                {newMatches.length > 0
                  ? `${newMatches.length} Potential Match${newMatches.length > 1 ? "es" : ""} Found!`
                  : "Monitoring Future Found Uploads"}
              </Badge>
            </div>
            <CardTitle className="pt-2">{item.title}</CardTitle>
            <CardDescription>{item.location.label}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {item.attributes.colors.map((c) => (
                <Badge key={c} variant="outline">
                  Color: {c}
                </Badge>
              ))}
              {item.attributes.brand && (
                <Badge variant="outline">Brand: {item.attributes.brand}</Badge>
              )}
              {item.attributes.extractedKeywords?.slice(0, 5).map((kw) => (
                <Badge key={kw} variant="secondary">
                  #{kw}
                </Badge>
              ))}
            </div>

            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              {newMatches.length > 0 ? (
                <Button asChild className="flex-1">
                  <Link href={`/matches?match=${newMatches[0].id}`}>
                    Inspect {newMatches[0].score}% Match
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              ) : (
                <Button asChild className="flex-1">
                  <Link href="/dashboard">
                    Go to My Dashboard
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSubmissionResult(null);
                  setTitle("");
                  setDescription("");
                  setColor("");
                  setBrand("");
                  setAdditionalIdentifyingInfo("");
                  setImageUrls([]);
                }}
              >
                Submit Another Report
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="space-y-2">
        <Badge variant="rose">
          <Search className="size-3" />
          Report Lost Belonging
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          File a Lost Item Investigation
        </h1>
        <p className="text-sm text-muted-foreground">
          Provide photos, visual traits, and last-seen location. Our AI agents
          will automatically match against existing and incoming found reports.
        </p>
      </div>

      <div aria-live="polite">
        {errorMsg && (
          <Alert variant="destructive">
            <AlertCircle className="size-4 text-rose-700" aria-hidden="true" />
            <div>
              <AlertTitle>Please check the form</AlertTitle>
              <AlertDescription>{errorMsg}</AlertDescription>
            </div>
          </Alert>
        )}
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>1. Item Photo &amp; Core Details</CardTitle>
            <CardDescription>
              Reference photos (even older photos of the item) significantly
              boost Image Intelligence matching accuracy.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <ImageUploadField
              id="lost-images"
              label="Item Image Upload"
              helperText="Upload a clear photo of your item or a similar model photo."
              images={imageUrls}
              onChange={setImageUrls}
              samplePresets={[
                { label: "Navy Bottle", url: "/items/navy-bottle.svg" },
                { label: "Laptop Sleeve", url: "/items/laptop-sleeve.svg" },
                { label: "Olive AirPods", url: "/items/airpods-olive.svg" },
              ]}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="lost-title">Item Name *</Label>
                <Input
                  id="lost-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Navy Hydro Flask 32oz Bottle"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lost-category">Category *</Label>
                <Select
                  value={category}
                  onValueChange={(v) => setCategory(v as ItemCategory)}
                >
                  <SelectTrigger id="lost-category">
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {ITEM_CATEGORIES.map((cat) => (
                      <SelectItem key={cat.value} value={cat.value}>
                        {cat.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="lost-color">Color(s) *</Label>
                <Input
                  id="lost-color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="e.g., Navy Blue, Black cap"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lost-brand">Brand / Model</Label>
                <Input
                  id="lost-brand"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g., Hydro Flask, Apple, Bellroy"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lost-description">Description *</Label>
              <Textarea
                id="lost-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe size, material, condition, stickers, case, or where it was placed..."
                required
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>2. Last Seen Location &amp; Time</CardTitle>
            <CardDescription>
              Used by the Matching Agent for spatial proximity and time
              causality checks.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <LocationPicker
              label="Last Seen Campus Location *"
              value={location}
              onChange={setLocation}
            />

            <div className="space-y-2">
              <Label htmlFor="lost-datetime">
                Approximate Date &amp; Time *
              </Label>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  id="lost-datetime"
                  type="datetime-local"
                  value={eventTimestamp}
                  onChange={(e) => setEventTimestamp(e.target.value)}
                  className="max-w-xs"
                  required
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEventTimestamp(formatLocalDateTime(1))}
                >
                  ~1 hr ago
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEventTimestamp(formatLocalDateTime(3))}
                >
                  ~3 hrs ago
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEventTimestamp(formatLocalDateTime(24))}
                >
                  Yesterday
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-indigo-200/80">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Lock className="size-4 text-primary" />
              <CardTitle>3. Additional Identifying Information</CardTitle>
            </div>
            <CardDescription>
              Kept private in your report profile to help prove ownership during
              blind verification.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Label htmlFor="lost-identifying">
              Unique markings, contents, or serial digits
            </Label>
            <Textarea
              id="lost-identifying"
              value={additionalIdentifyingInfo}
              onChange={(e) => setAdditionalIdentifyingInfo(e.target.value)}
              placeholder="e.g., Scratched initials 'A.R.' underneath, Redwood sticker, yellow CS170 sticky note inside..."
            />
          </CardContent>
        </Card>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button asChild variant="outline">
            <Link href="/dashboard">Cancel</Link>
          </Button>
          <Button type="submit" size="lg" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Running AI Extraction &amp; Matching...
              </>
            ) : (
              <>
                <Sparkles className="size-4" />
                Submit Lost Report
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

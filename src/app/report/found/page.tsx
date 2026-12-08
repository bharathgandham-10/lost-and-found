"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  ShieldCheck,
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
import {
  CAMPUS_LOCATIONS,
  ITEM_CATEGORIES,
  SAFE_HANDOFF_VENUES,
} from "@/lib/constants";
import type { GeoLocation, ItemCategory, ItemReport, MatchCandidate } from "@/types";

function formatLocalDateTime(offsetHours = 0) {
  const d = new Date(Date.now() - offsetHours * 3600_000);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export default function ReportFoundPage() {
  const { submitFoundReport } = useDetective();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ItemCategory>("accessories");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("");
  const [brand, setBrand] = useState("");
  const [eventTimestamp, setEventTimestamp] = useState("");
  const [custodyType, setCustodyType] = useState<"venue_desk" | "finder_held">(
    "venue_desk"
  );
  const [venueName, setVenueName] = useState(SAFE_HANDOFF_VENUES[0].name);
  const [hiddenVerificationTrait, setHiddenVerificationTrait] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [location, setLocation] = useState<GeoLocation>({
    lat: CAMPUS_LOCATIONS[0].lat,
    lng: CAMPUS_LOCATIONS[0].lng,
    label: CAMPUS_LOCATIONS[0].label,
    building: CAMPUS_LOCATIONS[0].building,
    placeId: CAMPUS_LOCATIONS[0].placeId,
    radiusMeters: 100,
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

    if (description.trim().length < 10) {
      setErrorMsg(
        "Please provide a clear description (at least 10 characters) of the found item."
      );
      return;
    }
    if (!color.trim()) {
      setErrorMsg("Please list the primary color(s) visible on the item.");
      return;
    }
    if (!eventTimestamp) {
      setErrorMsg("Please select when the item was found.");
      return;
    }

    const derivedTitle =
      title.trim() ||
      `${color.split(",")[0].trim()} ${brand ? `${brand.trim()} ` : ""}${
        ITEM_CATEGORIES.find((c) => c.value === category)?.label ?? "Item"
      }`;

    setIsSubmitting(true);
    try {
      const res = await submitFoundReport({
        title: derivedTitle,
        category,
        description,
        color,
        brand,
        location,
        eventTimestamp: new Date(eventTimestamp).toISOString(),
        custodyType,
        venueName: custodyType === "venue_desk" ? venueName : undefined,
        hiddenVerificationTrait,
        imageUrls,
      });
      setSubmissionResult(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Unable to submit found report. Please try again."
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
            <AlertTitle>Found Submission Indexed Securely</AlertTitle>
            <AlertDescription>
              Thank you for helping the campus community! Sensitive traits are
              isolated from public view until an owner passes AI verification.
            </AlertDescription>
          </div>
        </Alert>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="cyan">Found Submission</Badge>
              <Badge variant={newMatches.length > 0 ? "emerald" : "secondary"}>
                {newMatches.length > 0
                  ? `Paired with ${newMatches.length} Lost Report${newMatches.length > 1 ? "s" : ""}`
                  : "Waiting for Owner Report"}
              </Badge>
            </div>
            <CardTitle className="pt-2">{item.title}</CardTitle>
            <CardDescription>{item.location.label}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Custody:{" "}
              <strong className="text-foreground">
                {item.custodyType === "venue_desk"
                  ? item.venueName
                  : "Held by finder until verified handoff"}
              </strong>
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              {newMatches.length > 0 ? (
                <Button asChild className="flex-1">
                  <Link href={`/matches?match=${newMatches[0].id}`}>
                    View {newMatches[0].score}% Match
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              ) : (
                <Button asChild className="flex-1">
                  <Link href="/dashboard">
                    View in My Dashboard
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
                  setHiddenVerificationTrait("");
                  setImageUrls([]);
                }}
              >
                Report Another Found Item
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
        <Badge variant="cyan">
          <Sparkles className="size-3" />
          Report Found Belonging
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Submit a Found Item Safely
        </h1>
        <p className="text-sm text-muted-foreground">
          Upload a photo, category, location, and timestamp. Hidden details are
          locked behind our Ownership Verification Agent so only the real owner
          can claim it.
        </p>
      </div>

      <div aria-live="polite">
        {errorMsg && (
          <Alert variant="destructive">
            <AlertCircle className="size-4 text-rose-700" aria-hidden="true" />
            <div>
              <AlertTitle>Please complete required fields</AlertTitle>
              <AlertDescription>{errorMsg}</AlertDescription>
            </div>
          </Alert>
        )}
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>1. Found Item Image &amp; Classification</CardTitle>
            <CardDescription>
              Our Image Intelligence Agent automatically detects brand, color,
              and redacts visible IDs or serials from public previews.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <ImageUploadField
              id="found-images"
              label="Found Item Image Upload"
              helperText="Attach a photo of where or how the item was found."
              images={imageUrls}
              onChange={setImageUrls}
              samplePresets={[
                {
                  label: "Dark Blue Bottle",
                  url: "/items/navy-bottle-found.svg",
                },
                {
                  label: "Felt Laptop Pouch",
                  url: "/items/laptop-sleeve-found.svg",
                },
                { label: "Leather Wallet", url: "/items/leather-wallet.svg" },
              ]}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="found-category">Item Category *</Label>
                <Select
                  value={category}
                  onValueChange={(v) => setCategory(v as ItemCategory)}
                >
                  <SelectTrigger id="found-category">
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

              <div className="space-y-1.5">
                <Label htmlFor="found-title">Short Title (Optional)</Label>
                <Input
                  id="found-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Dark Blue Insulated Metal Water Bottle"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="found-color">Primary Color(s) *</Label>
                <Input
                  id="found-color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="e.g., Dark Blue, Black"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="found-brand">Visible Brand (If known)</Label>
                <Input
                  id="found-brand"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g., Hydro Flask, Apple"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="found-description">Item Description *</Label>
              <Textarea
                id="found-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe general appearance without giving away secret verification details..."
                required
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>2. Found Location &amp; Timestamp</CardTitle>
            <CardDescription>
              Exact placement helps match against recent lost timelines.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <LocationPicker
              label="Found Location *"
              value={location}
              onChange={setLocation}
              showRadius={false}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="found-datetime">Found Date &amp; Time *</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id="found-datetime"
                    type="datetime-local"
                    value={eventTimestamp}
                    onChange={(e) => setEventTimestamp(e.target.value)}
                    className="flex-1 min-w-[200px]"
                    required
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEventTimestamp(formatLocalDateTime(0))}
                  >
                    Just now
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="found-custody">Current Item Custody *</Label>
                <Select
                  value={custodyType}
                  onValueChange={(v) =>
                    setCustodyType(v as "venue_desk" | "finder_held")
                  }
                >
                  <SelectTrigger id="found-custody">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="venue_desk">
                      Turned in at Campus Desk
                    </SelectItem>
                    <SelectItem value="finder_held">
                      Keeping Safely Until Verified Pickup
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {custodyType === "venue_desk" && (
              <div className="space-y-1.5">
                <Label htmlFor="found-venue">Campus Desk Drop-off Point</Label>
                <Select value={venueName} onValueChange={setVenueName}>
                  <SelectTrigger id="found-venue">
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
            )}
          </CardContent>
        </Card>

        <Card className="border-cyan-200">
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-cyan-700" />
              <CardTitle>3. Private Ownership Verification Trait</CardTitle>
            </div>
            <CardDescription>
              Never shown publicly. Our Verification Agent uses this secret
              detail to challenge claimants.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Label htmlFor="found-secret">
              Hidden detail only the true owner would know
            </Label>
            <Textarea
              id="found-secret"
              value={hiddenVerificationTrait}
              onChange={(e) => setHiddenVerificationTrait(e.target.value)}
              placeholder="e.g., Redwood National Park sticker and scratched initials A.R. on bottom, or blue velcro tie on cable..."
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
                Indexing Found Item...
              </>
            ) : (
              <>
                <Sparkles className="size-4" />
                Submit Found Item
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  LogOut,
  Save,
  UserCheck,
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
import { detectiveApi } from "@/lib/api-client";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { signOut } from "firebase/auth";

export default function ProfilePage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState("user");
  const [displayName, setDisplayName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [campusId, setCampusId] = useState("");
  const [pushEnabled, setPushEnabled] = useState(true);
  const [emailFallback, setEmailFallback] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const auth = getFirebaseClientAuth();
        const token = auth?.currentUser
          ? await auth.currentUser.getIdToken()
          : null;
        const { user } = await detectiveApi.getProfile(token);
        if (!active) return;
        setEmail(user.email);
        setRole(user.role);
        setDisplayName(user.displayName);
        setPhoneNumber(user.phoneNumber ?? "");
        setCampusId(user.campusId ?? "");
        setPushEnabled(user.notificationPrefs?.pushEnabled ?? true);
        setEmailFallback(user.notificationPrefs?.emailFallback ?? true);
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Sign in to load your Firestore profile."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSaving(true);
    try {
      const auth = getFirebaseClientAuth();
      const token = auth?.currentUser
        ? await auth.currentUser.getIdToken()
        : null;
      await detectiveApi.updateProfile(
        {
          displayName,
          phoneNumber: phoneNumber || undefined,
          campusId: campusId || undefined,
          notificationPrefs: { pushEnabled, emailFallback },
        },
        token
      );
      setSuccessMsg("Profile settings saved to Firestore.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save profile."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    const auth = getFirebaseClientAuth();
    const token = auth?.currentUser
      ? await auth.currentUser.getIdToken()
      : null;
    await detectiveApi.logout(token).catch(() => {});
    if (auth) await signOut(auth).catch(() => {});
    setEmail("");
    setErrorMsg("Signed out.");
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10 sm:px-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Badge variant="indigo" className="mb-2">
            <UserCheck className="size-3" />
            Firestore Profile Management
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Account &amp; Notification Settings
          </h1>
        </div>
        {email && (
          <Button type="button" variant="outline" size="sm" onClick={handleLogout}>
            <LogOut className="size-4" />
            Sign Out
          </Button>
        )}
      </div>

      {loading ? (
        <Card>
          <CardContent className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Loading profile from Firebase...
          </CardContent>
        </Card>
      ) : errorMsg && !email ? (
        <Alert variant="warning">
          <AlertCircle className="size-4 text-amber-700" />
          <div className="space-y-2">
            <AlertTitle>Authentication Required</AlertTitle>
            <AlertDescription>{errorMsg}</AlertDescription>
            <Button asChild size="sm">
              <Link href="/login">Go to Sign In</Link>
            </Button>
          </div>
        </Alert>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{displayName || "Campus Member"}</CardTitle>
              <Badge variant="outline" className="capitalize">
                Role: {role}
              </Badge>
            </div>
            <CardDescription>{email}</CardDescription>
          </CardHeader>
          <CardContent>
            {errorMsg && (
              <Alert variant="destructive" className="mb-4">
                <AlertCircle className="size-4" />
                <AlertDescription>{errorMsg}</AlertDescription>
              </Alert>
            )}
            {successMsg && (
              <Alert variant="success" className="mb-4">
                <CheckCircle2 className="size-4 text-emerald-700" />
                <AlertDescription>{successMsg}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="prof-name">Display Name</Label>
                <Input
                  id="prof-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="prof-campus">Campus ID</Label>
                  <Input
                    id="prof-campus"
                    value={campusId}
                    onChange={(e) => setCampusId(e.target.value)}
                    placeholder="STU-90124"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prof-phone">Phone (Private)</Label>
                  <Input
                    id="prof-phone"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+1 (555) 010-2910"
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-border bg-slate-50/60 p-4 text-sm">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pushEnabled}
                    onChange={(e) => setPushEnabled(e.target.checked)}
                    className="size-4 accent-indigo-700"
                  />
                  <span>Enable Firebase Cloud Messaging push alerts</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={emailFallback}
                    onChange={(e) => setEmailFallback(e.target.checked)}
                    className="size-4 accent-indigo-700"
                  />
                  <span>Send email alerts for verified match updates</span>
                </label>
              </div>

              <Button type="submit" disabled={saving}>
                {saving ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Save Profile
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

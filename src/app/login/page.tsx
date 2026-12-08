"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  LockKeyhole,
  LogIn,
  UserPlus,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { detectiveApi } from "@/lib/api-client";
import {
  getFirebaseClientAuth,
  isFirebaseClientConfigured,
} from "@/lib/firebase/client";
import { signInWithCustomToken, signInWithEmailAndPassword } from "firebase/auth";

export default function LoginPage() {
  const router = useRouter();
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regCampusId, setRegCampusId] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoading(true);
    try {
      if (isFirebaseClientConfigured()) {
        const auth = getFirebaseClientAuth();
        if (auth) {
          const cred = await signInWithEmailAndPassword(
            auth,
            loginEmail,
            loginPassword
          );
          const idToken = await cred.user.getIdToken();
          await detectiveApi.getProfile(idToken);
          setSuccessMsg("Signed in via Firebase Authentication.");
          router.push("/profile");
          return;
        }
      }

      const res = await detectiveApi.login({
        email: loginEmail,
        password: loginPassword,
      });
      setSuccessMsg(`Welcome back, ${res.user.displayName}!`);
      router.push("/profile");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoading(true);
    try {
      const res = await detectiveApi.register({
        displayName: regName,
        email: regEmail,
        password: regPassword,
        campusId: regCampusId || undefined,
      });

      if (isFirebaseClientConfigured()) {
        const auth = getFirebaseClientAuth();
        if (auth) {
          await signInWithCustomToken(auth, res.customToken);
        }
      }

      setSuccessMsg(
        `Account created for ${res.user.displayName}. You can now manage your profile and submit reports.`
      );
      router.push("/profile");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <div className="mb-6 space-y-2 text-center">
        <Badge variant="indigo">
          <LockKeyhole className="size-3" />
          Firebase Authentication
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Sign In or Create Account
        </h1>
        <p className="text-sm text-muted-foreground">
          Verify your campus identity to protect lost reports, found
          submissions, and ownership verification challenges.
        </p>
      </div>

      {errorMsg && (
        <Alert variant="destructive" className="mb-4">
          <AlertCircle className="size-4 text-rose-700" />
          <div>
            <AlertTitle>Authentication Error</AlertTitle>
            <AlertDescription>{errorMsg}</AlertDescription>
          </div>
        </Alert>
      )}

      {successMsg && (
        <Alert variant="success" className="mb-4">
          <CheckCircle2 className="size-4 text-emerald-700" />
          <div>
            <AlertTitle>Success</AlertTitle>
            <AlertDescription>{successMsg}</AlertDescription>
          </div>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Campus Account Access</CardTitle>
          <CardDescription>
            Secured with Firebase ID tokens and HttpOnly session cookies.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="login" className="space-y-4">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Sign In</TabsTrigger>
              <TabsTrigger value="register">Register</TabsTrigger>
            </TabsList>

            <TabsContent value="login">
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="login-email">Campus Email</Label>
                  <Input
                    id="login-email"
                    type="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="you@campus.edu"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="login-password">Password</Label>
                  <Input
                    id="login-password"
                    type="password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <LogIn className="size-4" />
                  )}
                  Sign In
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="register">
              <form onSubmit={handleRegister} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="reg-name">Full Name</Label>
                  <Input
                    id="reg-name"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Alex Rivera"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reg-email">Campus Email</Label>
                  <Input
                    id="reg-email"
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="arivera@campus.edu"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reg-campus">Campus ID (Optional)</Label>
                  <Input
                    id="reg-campus"
                    value={regCampusId}
                    onChange={(e) => setRegCampusId(e.target.value)}
                    placeholder="STU-90124"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reg-password">
                    Password (min 8 characters)
                  </Label>
                  <Input
                    id="reg-password"
                    type="password"
                    minLength={8}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <UserPlus className="size-4" />
                  )}
                  Create Account
                </Button>
              </form>
            </TabsContent>
          </Tabs>

          <div className="mt-5 border-t border-border pt-4 text-center text-xs text-muted-foreground">
            Just exploring?{" "}
            <Link
              href="/dashboard"
              className="font-semibold text-primary hover:underline"
            >
              Return to Interactive Demo Dashboard
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

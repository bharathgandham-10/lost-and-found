"use client";

import {
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type MessagePayload,
} from "firebase/messaging";
import {
  getFirebaseClientApp,
  getFirebaseClientAuth,
  isFirebaseClientConfigured,
} from "@/lib/firebase/client";

export interface FcmRegistrationResult {
  status: "enabled" | "unsupported" | "denied" | "not_configured";
  token?: string;
  message: string;
}

export async function registerWebPushNotifications(): Promise<FcmRegistrationResult> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return {
      status: "unsupported",
      message: "Web Push notifications are not supported in this browser.",
    };
  }

  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
  if (!isFirebaseClientConfigured() || !vapidKey) {
    return {
      status: "not_configured",
      message:
        "Firebase Web Push requires NEXT_PUBLIC_FIREBASE_* and NEXT_PUBLIC_FIREBASE_VAPID_KEY.",
    };
  }

  const supported = await isSupported();
  if (!supported) {
    return {
      status: "unsupported",
      message: "Firebase Messaging is not supported in this browser context.",
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return {
      status: "denied",
      message:
        "Browser notification permission was denied. Enable notifications in browser settings.",
    };
  }

  const app = getFirebaseClientApp();
  if (!app) {
    return {
      status: "not_configured",
      message: "Firebase client app is not initialized.",
    };
  }

  const swRegistration = await navigator.serviceWorker.register(
    "/firebase-messaging-sw.js"
  );
  const messaging = getMessaging(app);
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: swRegistration,
  });

  if (!token) {
    return {
      status: "unsupported",
      message: "Could not obtain an FCM device registration token.",
    };
  }

  // Persist FCM token to authenticated user's Firestore profile if signed in
  const auth = getFirebaseClientAuth();
  const idToken = auth?.currentUser
    ? await auth.currentUser.getIdToken()
    : null;

  await fetch("/api/users/me", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    },
    credentials: "include",
    body: JSON.stringify({ fcmToken: token }),
  }).catch(() => {
    // Allow local token registration even before user completes sign-in
  });

  return {
    status: "enabled",
    token,
    message: "Push notifications enabled for match and recovery alerts.",
  };
}

export async function subscribeForegroundPush(
  callback: (payload: MessagePayload) => void
): Promise<() => void> {
  if (typeof window === "undefined") return () => {};
  const supported = await isSupported().catch(() => false);
  const app = getFirebaseClientApp();
  if (!supported || !app) return () => {};

  const messaging = getMessaging(app);
  return onMessage(messaging, callback);
}

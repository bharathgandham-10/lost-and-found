"use client";

import React, { useState } from "react";
import { BellRing, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { registerWebPushNotifications } from "@/lib/firebase/messaging";

export function PushNotificationsToggle() {
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);

  const handleEnable = async () => {
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await registerWebPushNotifications();
      setEnabled(res.status === "enabled");
      setStatusMsg(res.message);
    } catch (err) {
      setStatusMsg(
        err instanceof Error
          ? err.message
          : "Unable to enable push notifications."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center">
      <Button
        type="button"
        variant={enabled ? "outline" : "default"}
        size="sm"
        disabled={loading}
        onClick={handleEnable}
      >
        {loading ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : enabled ? (
          <CheckCircle2 className="size-3.5 text-emerald-600" />
        ) : (
          <BellRing className="size-3.5" />
        )}
        {enabled ? "Push Alerts Enabled" : "Enable Web Push (FCM)"}
      </Button>
      {statusMsg && (
        <span className="text-xs text-muted-foreground">{statusMsg}</span>
      )}
    </div>
  );
}

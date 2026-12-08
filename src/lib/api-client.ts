import type {
  CreateFoundReportInput,
  CreateLostReportInput,
  ItemCategory,
  ItemStatus,
} from "@/types";

export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  idToken?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (idToken) {
    headers.set("Authorization", `Bearer ${idToken}`);
  }
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: "include",
  });

  const data = (await res.json().catch(() => ({}))) as T & ApiErrorPayload;
  if (!res.ok) {
    throw new Error(
      data.error?.message ?? `Request failed with status ${res.status}`
    );
  }
  return data;
}

export const detectiveApi = {
  register(payload: {
    email: string;
    password: string;
    displayName: string;
    campusId?: string;
  }) {
    return apiRequest<{
      user: {
        uid: string;
        email: string;
        displayName: string;
        campusId?: string | null;
        role: "user" | "staff" | "admin";
      };
      customToken: string;
    }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }) {
    return apiRequest<{
      idToken: string;
      refreshToken?: string;
      user: {
        uid: string;
        email: string;
        displayName: string;
        campusId?: string | null;
        phoneNumber?: string | null;
        role: "user" | "staff" | "admin";
      };
    }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  logout(idToken?: string | null) {
    return apiRequest<{ ok: boolean }>(
      "/api/auth/logout",
      { method: "POST" },
      idToken
    );
  },

  getProfile(idToken?: string | null) {
    return apiRequest<{
      user: {
        uid: string;
        email: string;
        displayName: string;
        phoneNumber?: string | null;
        campusId?: string | null;
        role: "user" | "staff" | "admin";
        notificationPrefs: { pushEnabled: boolean; emailFallback: boolean };
      };
    }>("/api/users/me", { method: "GET" }, idToken);
  },

  updateProfile(
    payload: {
      displayName?: string;
      phoneNumber?: string;
      campusId?: string;
      notificationPrefs?: { pushEnabled: boolean; emailFallback: boolean };
    },
    idToken?: string | null
  ) {
    return apiRequest<{ user: Record<string, unknown> }>(
      "/api/users/me",
      { method: "PATCH", body: JSON.stringify(payload) },
      idToken
    );
  },

  uploadImage(
    file: File,
    reportType: "lost" | "found",
    idToken?: string | null
  ) {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("reportType", reportType);
    return apiRequest<{
      path: string;
      url: string;
      contentType: string;
      size: number;
    }>("/api/uploads", { method: "POST", body: formData }, idToken);
  },

  listReports(
    params?: {
      type?: "lost" | "found" | "all";
      category?: ItemCategory;
      status?: ItemStatus;
      mine?: boolean;
      search?: string;
      includeDemo?: boolean;
    },
    idToken?: string | null
  ) {
    const sp = new URLSearchParams();
    if (params?.type) sp.set("type", params.type);
    if (params?.category) sp.set("category", params.category);
    if (params?.status) sp.set("status", params.status);
    if (params?.mine !== undefined) sp.set("mine", String(params.mine));
    if (params?.search) sp.set("search", params.search);
    if (params?.includeDemo !== undefined) {
      sp.set("includeDemo", String(params.includeDemo));
    }
    return apiRequest<{ reports: Array<Record<string, unknown>>; count: number }>(
      `/api/reports?${sp.toString()}`,
      { method: "GET" },
      idToken
    );
  },

  createLostReport(
    payload: CreateLostReportInput,
    idToken?: string | null
  ) {
    return apiRequest<{
      report: Record<string, unknown>;
      matchedIds: string[];
    }>(
      "/api/reports/lost",
      { method: "POST", body: JSON.stringify(payload) },
      idToken
    );
  },

  createFoundReport(
    payload: CreateFoundReportInput,
    idToken?: string | null
  ) {
    return apiRequest<{
      report: Record<string, unknown>;
      matchedIds: string[];
    }>(
      "/api/reports/found",
      { method: "POST", body: JSON.stringify(payload) },
      idToken
    );
  },

  updateReport(
    type: "lost" | "found",
    id: string,
    payload: Record<string, unknown>,
    idToken?: string | null
  ) {
    return apiRequest<{ report: Record<string, unknown> }>(
      `/api/reports/${type}/${id}`,
      { method: "PATCH", body: JSON.stringify(payload) },
      idToken
    );
  },

  deleteReport(type: "lost" | "found", id: string, idToken?: string | null) {
    return apiRequest<{ deleted: boolean; id: string }>(
      `/api/reports/${type}/${id}`,
      { method: "DELETE" },
      idToken
    );
  },

  listMatches(includeDemo = false, idToken?: string | null) {
    return apiRequest<{ matches: Array<Record<string, unknown>> }>(
      `/api/matches?includeDemo=${includeDemo}`,
      { method: "GET" },
      idToken
    );
  },

  submitVerification(
    matchId: string,
    answers: Record<string, string>,
    idToken?: string | null
  ) {
    return apiRequest<{
      verification: {
        decision: "verified" | "needs_staff_review" | "rejected";
        confidence: number;
        reasoning: string;
      };
    }>(
      `/api/verification/${matchId}`,
      { method: "POST", body: JSON.stringify({ answers }) },
      idToken
    );
  },

  scheduleRecovery(
    matchId: string,
    payload: {
      handoffMode: "venue_desk" | "safe_meetup";
      meetingLocation: string;
      scheduledWindowLabel: string;
    },
    idToken?: string | null
  ) {
    return apiRequest<{
      recovery: { handoffCode: string; status: string };
    }>(
      `/api/recovery/${matchId}`,
      { method: "POST", body: JSON.stringify(payload) },
      idToken
    );
  },

  completeRecovery(
    matchId: string,
    handoffCode: string,
    idToken?: string | null
  ) {
    return apiRequest<{
      recovery: { status: string; completedAt: string };
    }>(
      `/api/recovery/${matchId}`,
      { method: "PATCH", body: JSON.stringify({ handoffCode }) },
      idToken
    );
  },
};

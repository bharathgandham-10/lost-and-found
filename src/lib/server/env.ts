import "server-only";

export function getServerEnv() {
  return {
    firebaseProjectId: process.env.FIREBASE_PROJECT_ID ?? "",
    firebaseClientEmail: process.env.FIREBASE_CLIENT_EMAIL ?? "",
    firebasePrivateKey: (process.env.FIREBASE_PRIVATE_KEY ?? "").replace(
      /\\n/g,
      "\n"
    ),
    firebaseStorageBucket:
      process.env.FIREBASE_STORAGE_BUCKET ??
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ??
      "",
    firebaseWebApiKey:
      process.env.FIREBASE_WEB_API_KEY ??
      process.env.NEXT_PUBLIC_FIREBASE_API_KEY ??
      "",
    appHmacSecret:
      process.env.APP_HMAC_SECRET ?? "dev-only-ephemeral-hmac-secret",
    allowDemoSeed: process.env.ALLOW_DEMO_SEED === "true",
    geminiApiKey: process.env.GEMINI_API_KEY ?? "",
    geminiModel: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
    googleMapsServerApiKey:
      process.env.GOOGLE_MAPS_SERVER_API_KEY ??
      process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ??
      "",
  };
}

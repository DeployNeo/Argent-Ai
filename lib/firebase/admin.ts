import type { Auth } from "firebase-admin/auth";

let cachedAuth: Auth | null = null;
let cachedFirestore: import("firebase-admin/firestore").Firestore | null = null;

function requireEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is not configured.`);
  }
  return value;
}

/**
 * Lazily initializes Firebase Admin only when a route handler runs with valid env.
 * Uses dynamic import so `next build` does not eagerly load Admin SDK on the server graph.
 */
export async function getAdminAuth(): Promise<Auth> {
  if (cachedAuth) return cachedAuth;

  const projectId = requireEnv("FIREBASE_PROJECT_ID");
  const clientEmail = requireEnv("FIREBASE_CLIENT_EMAIL");
  const rawKey = requireEnv("FIREBASE_PRIVATE_KEY");
  const privateKey = rawKey.replace(/\\n/g, "\n");

  const { cert, getApps, initializeApp } = await import("firebase-admin/app");
  const { getAuth } = await import("firebase-admin/auth");

  const app =
    getApps()[0] ??
    initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey,
      }),
    });

  cachedAuth = getAuth(app);
  return cachedAuth;
}

export async function getAdminFirestore() {
  if (cachedFirestore) return cachedFirestore;

  // Reuse the same env-driven admin app initialization as `getAdminAuth()`.
  const projectId = requireEnv("FIREBASE_PROJECT_ID");
  const clientEmail = requireEnv("FIREBASE_CLIENT_EMAIL");
  const rawKey = requireEnv("FIREBASE_PRIVATE_KEY");
  const privateKey = rawKey.replace(/\\n/g, "\n");

  const { cert, getApps, initializeApp } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");

  const app =
    getApps()[0] ??
    initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey,
      }),
    });

  cachedFirestore = getFirestore(app);
  return cachedFirestore;
}

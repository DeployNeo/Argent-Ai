/**
 * Maps Firebase Auth error codes to safe, user-facing text (no project IDs or API keys).
 */

const MESSAGES: Record<string, string> = {
  "auth/invalid-credential": "Incorrect email or password.",
  "auth/user-not-found": "Incorrect email or password.",
  "auth/wrong-password": "Incorrect email or password.",
  "auth/invalid-email": "Please enter a valid email address.",
  "auth/email-already-in-use": "An account with this email already exists.",
  "auth/weak-password": "Password is too weak. Choose a stronger password.",
  "auth/operation-not-allowed":
    "This sign-in method is disabled. Enable Email/Password in the Firebase console.",
  "auth/user-disabled": "This account has been disabled.",
  "auth/too-many-requests": "Too many attempts. Please wait and try again.",
  "auth/network-request-failed": "Network error. Check your connection and try again.",
  "auth/api-key-not-valid-please-pass-a-valid-api-key":
    "App configuration error. Verify Firebase web settings and restart the dev server.",
  "auth/invalid-api-key": "App configuration error. Verify Firebase web settings and restart the dev server.",
};

export function normalizeFirebaseAuthCode(code: string | undefined): string | undefined {
  if (!code) return undefined;
  const trimmed = code.trim().replace(/\.+$/, "");
  const lowered = trimmed.toLowerCase();
  if (lowered.includes("api-key-not-valid") || lowered.includes("invalid-api-key")) {
    return "auth/api-key-not-valid-please-pass-a-valid-api-key";
  }
  return trimmed;
}

export function firebaseAuthUserMessage(error: unknown, fallback = "Something went wrong. Please try again.") {
  const record = error && typeof error === "object" ? (error as Record<string, unknown>) : null;
  const rawCode = typeof record?.code === "string" ? record.code : undefined;
  const code = normalizeFirebaseAuthCode(rawCode);
  if (code && MESSAGES[code]) return MESSAGES[code];

  const fromError = error instanceof Error ? error.message : undefined;
  if (typeof fromError === "string" && fromError.includes("Firebase:")) {
    if (/invalid-credential|wrong-password|user-not-found/i.test(fromError)) {
      return MESSAGES["auth/invalid-credential"] ?? fallback;
    }
    if (/email-already-in-use/i.test(fromError)) {
      return MESSAGES["auth/email-already-in-use"] ?? fallback;
    }
    if (/weak-password/i.test(fromError)) {
      return MESSAGES["auth/weak-password"] ?? fallback;
    }
    if (/invalid-email/i.test(fromError)) {
      return MESSAGES["auth/invalid-email"] ?? fallback;
    }
    if (/api-key|invalid-api-key/i.test(fromError)) {
      return MESSAGES["auth/api-key-not-valid-please-pass-a-valid-api-key"] ?? fallback;
    }
  }

  return fallback;
}

export function firebaseAuthDevLogPayload(error: unknown) {
  const record = error && typeof error === "object" ? (error as Record<string, unknown>) : null;
  return {
    code: typeof record?.code === "string" ? record.code : undefined,
    message: error instanceof Error ? error.message : undefined,
    name: error instanceof Error ? error.name : undefined,
  };
}

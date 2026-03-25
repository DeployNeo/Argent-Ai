"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { z } from "zod";
import { ArrowRight, Lock, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { firebaseAuthDevLogPayload, firebaseAuthUserMessage } from "@/lib/auth-errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const signupSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .regex(/[A-Z]/, "Include one uppercase letter.")
    .regex(/[0-9]/, "Include one number.")
    .regex(/[^A-Za-z0-9]/, "Include one symbol."),
});

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export default function Home() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [expiresIn, setExpiresIn] = useState(0);
  const [loading, setLoading] = useState(false);
  const [debugOtp, setDebugOtp] = useState<string | null>(null);

  useEffect(() => {
    if (!expiresIn) return;
    const id = setInterval(() => setExpiresIn((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearInterval(id);
  }, [expiresIn]);

  const startOtp = async () => {
    const auth = getFirebaseAuth();
    const postOtp = async (token: string) => {
      return fetch("/api/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: token }),
      });
    };

    const user = auth.currentUser;
    if (!user) throw new Error("Session not found.");

    const requestFreshToken = async () => {
      // `reload()` ensures we get the latest token metadata from Firebase.
      await user.reload();
      return user.getIdToken(true);
    };

    let res = await postOtp(await requestFreshToken());

    // Some accounts can hit temporary clock/refresh edge-cases.
    // Retry a couple of times with a forced refresh.
    for (let i = 0; i < 2 && !res.ok; i++) {
      const maybe = await res.json().catch(() => null);
      const details =
        maybe && typeof maybe.details === "string"
          ? maybe.details
          : maybe && typeof maybe.debugError === "string"
            ? maybe.debugError
            : undefined;
      const shouldRetry =
        typeof details === "string" &&
        /id-token-expired|token expired|expired id token/i.test(details);
      if (!shouldRetry) break;
      res = await postOtp(await requestFreshToken());
    }

    const data = (await res.json()) as {
      error?: string;
      details?: string;
      challengeId?: string;
      expiresIn?: number;
      debugOtp?: string;
      debugError?: string;
    };
    if (!res.ok) {
      const details =
        typeof data.details === "string"
          ? data.details
          : typeof data.debugError === "string"
            ? data.debugError
            : undefined;
      throw new Error(
        details
          ? `${data.error ?? "Could not send verification code."} (${details})`
          : data.error ?? "Could not send verification code.",
      );
    }
    setChallengeId(data.challengeId ?? null);
    setExpiresIn(typeof data.expiresIn === "number" ? data.expiresIn : 0);
    setDebugOtp(data.debugOtp ?? null);
    toast.success("Verification code sent.");
  };

  const submitAuth = async () => {
    try {
      setLoading(true);
      const validated = (mode === "signup" ? signupSchema : loginSchema).parse({
        email,
        password,
      });
      const auth = getFirebaseAuth();
      if (mode === "signup") {
        await createUserWithEmailAndPassword(auth, validated.email, validated.password);
      } else {
        await signInWithEmailAndPassword(auth, validated.email, validated.password);
      }
      // Ensure we have the latest auth state right after sign-in.
      await auth.currentUser?.reload().catch(() => {});
      await startOtp();
    } catch (error) {
      if (error instanceof z.ZodError) {
        toast.error(error.issues.map((i) => i.message).join(" "));
        return;
      }
      if (process.env.NODE_ENV === "development") {
        console.error("Auth error (dev)", firebaseAuthDevLogPayload(error));
      }
      const isFirebaseShape =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        typeof (error as { code?: unknown }).code === "string" &&
        String((error as { code: string }).code).startsWith("auth/");
      const msg = error instanceof Error ? error.message : "";
      if (!isFirebaseShape && msg && !msg.startsWith("Firebase:")) {
        toast.error(msg);
        return;
      }
      toast.error(firebaseAuthUserMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    try {
      setLoading(true);
      const auth = getFirebaseAuth();
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken || !challengeId) throw new Error("No active verification step. Sign in again.");

      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken, challengeId, otp }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Verification failed.");

      toast.success("Verification complete.");
      router.push("/chat");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "OTP verification failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-zinc-950 p-6 text-zinc-50">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_100%_80%_at_50%_-30%,rgba(99,102,241,0.22),transparent),radial-gradient(ellipse_60%_50%_at_100%_0%,rgba(16,185,129,0.12),transparent),radial-gradient(ellipse_50%_40%_at_0%_100%,rgba(244,114,182,0.08),transparent)]"
        aria-hidden
      />

      <div className="relative z-10 w-full max-w-[420px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/25 to-emerald-500/15 ring-1 ring-white/10 shadow-lg shadow-black/40">
            <Sparkles className="size-7 text-indigo-200" strokeWidth={1.5} />
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-white">Argent AI</h1>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-zinc-400">
            Sign in with your workspace account. We use a quick verification step after Firebase auth.
          </p>
        </div>

        <div
          className={cn(
            "rounded-3xl border border-white/[0.08] bg-zinc-900/70 p-8 shadow-2xl shadow-black/50 ring-1 ring-white/[0.04] backdrop-blur-2xl",
            "supports-[backdrop-filter]:bg-zinc-900/55",
          )}
        >
          {!challengeId ? (
            <>
              <div
                className="mb-6 grid grid-cols-2 gap-1 rounded-2xl bg-zinc-950/80 p-1 ring-1 ring-white/[0.06]"
                role="tablist"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "login"}
                  onClick={() => setMode("login")}
                  className={cn(
                    "rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                    mode === "login"
                      ? "bg-white/[0.1] text-white shadow-sm ring-1 ring-white/10"
                      : "text-zinc-500 hover:text-zinc-300",
                  )}
                >
                  Log in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signup"}
                  onClick={() => setMode("signup")}
                  className={cn(
                    "rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                    mode === "signup"
                      ? "bg-white/[0.1] text-white shadow-sm ring-1 ring-white/10"
                      : "text-zinc-500 hover:text-zinc-300",
                  )}
                >
                  Sign up
                </button>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="auth-email" className="text-xs font-medium text-zinc-400">
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
                    <Input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-11 rounded-xl border-white/[0.08] bg-zinc-950/50 pl-10 text-[15px] placeholder:text-zinc-600 focus-visible:ring-indigo-500/40"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label htmlFor="auth-password" className="text-xs font-medium text-zinc-400">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
                    <Input
                      id="auth-password"
                      type="password"
                      autoComplete={mode === "signup" ? "new-password" : "current-password"}
                      placeholder={mode === "signup" ? "8+ chars, upper, number, symbol" : "••••••••"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-11 rounded-xl border-white/[0.08] bg-zinc-950/50 pl-10 text-[15px] placeholder:text-zinc-600 focus-visible:ring-indigo-500/40"
                    />
                  </div>
                </div>

                <Button
                  className="mt-2 h-11 w-full rounded-xl bg-white text-zinc-950 text-[15px] font-semibold shadow-lg shadow-black/25 hover:bg-zinc-100"
                  onClick={submitAuth}
                  disabled={loading}
                >
                  {loading ? (
                    "Please wait…"
                  ) : (
                    <span className="flex items-center justify-center gap-2">
                      {mode === "login" ? "Continue" : "Create account"}
                      <ArrowRight className="size-4" />
                    </span>
                  )}
                </Button>
              </div>
            </>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3">
                <ShieldCheck className="size-9 shrink-0 text-emerald-400/90" strokeWidth={1.5} />
                <div>
                  <p className="text-sm font-medium text-white">Check your email</p>
                  <p className="text-xs text-zinc-400">
                    We sent a 6-digit OTP to <span className="text-zinc-200">{email}</span>.
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                <label htmlFor="auth-otp" className="text-xs font-medium text-zinc-400">
                  Verification code
                </label>
                <Input
                  id="auth-otp"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  className="h-12 rounded-xl border-white/[0.08] bg-zinc-950/50 text-center font-mono text-2xl tracking-[0.35em] text-white placeholder:text-zinc-700 focus-visible:ring-emerald-500/40"
                />
              </div>
                {debugOtp ? (
                  <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-3 text-center">
                    <p className="text-xs font-medium text-amber-200">Dev OTP (email not configured)</p>
                    <p className="mt-1 font-mono text-2xl tracking-[0.28em] text-amber-100">{debugOtp}</p>
                    <p className="mt-1 text-[11px] text-amber-200/70">
                      This code is shown only in development (NODE_ENV !== production).
                    </p>
                  </div>
                ) : null}
              <p className="text-center text-xs tabular-nums text-zinc-500">
                Code expires in <span className="text-zinc-300">{expiresIn}s</span>
              </p>
              <Button
                className="h-11 w-full rounded-xl bg-emerald-500 text-[15px] font-semibold text-emerald-950 shadow-lg shadow-emerald-950/30 hover:bg-emerald-400"
                onClick={verifyOtp}
                disabled={loading || otp.length < 6}
              >
                {loading ? "Verifying…" : "Verify & open workspace"}
              </Button>
            </div>
          )}
        </div>

        <p className="mt-8 text-center text-[11px] leading-relaxed text-zinc-600">
          Encrypted session · Firebase Auth · OTP verification
        </p>
      </div>
    </main>
  );
}

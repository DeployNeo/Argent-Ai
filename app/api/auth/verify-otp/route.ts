import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminAuth } from "@/lib/firebase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { setOtpSession } from "@/lib/session";
import { verifyOtp } from "@/lib/otp-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodySchema = z.object({
  idToken: z.string().min(10),
  challengeId: z.string().min(12),
  otp: z.string().length(6).regex(/^\d{6}$/),
});

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    const limiter = rateLimit(`verify:${ip}`, 10, 60_000);
    if (!limiter.allowed) {
      return NextResponse.json(
        { error: `Too many attempts. Retry in ${limiter.retryAfter}s.` },
        { status: 429 },
      );
    }

    const { idToken, challengeId, otp } = bodySchema.parse(await req.json());
    const adminAuth = await getAdminAuth();
    const decoded = await adminAuth.verifyIdToken(idToken);
    const result = await verifyOtp(challengeId, otp, decoded.uid);

    if (!result.ok) {
      const message =
        result.reason === "expired"
          ? "OTP expired. Request a new code."
          : result.reason === "blocked"
            ? "Maximum retries exceeded."
            : result.reason === "wrong"
              ? `Invalid OTP. Retries left: ${result.remainingRetries}`
              : "Invalid OTP request.";
      return NextResponse.json({ error: message }, { status: 400 });
    }

    await setOtpSession(decoded.uid);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "OTP verification failed." },
      { status: 400 },
    );
  }
}

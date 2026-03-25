import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminAuth } from "@/lib/firebase/admin";
import { createOtp } from "@/lib/otp-store";
import { sendOtpEmail } from "@/lib/email/send-otp-email";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodySchema = z.object({
  idToken: z.string().min(10),
});

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    const limiter = rateLimit(`otp:${ip}`, 5, 60_000);
    if (!limiter.allowed) {
      return NextResponse.json(
        { error: `Too many requests. Retry in ${limiter.retryAfter}s.` },
        { status: 429 },
      );
    }

    const { idToken } = bodySchema.parse(await req.json());
    const adminAuth = await getAdminAuth();
    const decoded = await adminAuth.verifyIdToken(idToken);
    const { otp, challengeId, expiresIn } = await createOtp(decoded.uid);

    const email = decoded.email;
    if (!email) {
      return NextResponse.json(
        { error: "No email found for this account. Please sign in again." },
        { status: 400 },
      );
    }

    try {
      await sendOtpEmail({ to: email, otp, expiresIn });
    } catch (emailError) {
      console.error(emailError);
      const message =
        emailError instanceof Error ? emailError.message : "Could not send OTP email.";

      // Developer-friendly fallback: allow OTP verification in dev even if email sending is not configured.
      if (process.env.NODE_ENV !== "production") {
        return NextResponse.json({
          challengeId,
          expiresIn,
          debugOtp: otp,
          debugError: message,
        });
      }

      return NextResponse.json(
        {
          error:
            "Could not send OTP email. Configure SMTP_* variables in your .env (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM).",
          details: message,
        },
        { status: 500 },
      );
    }

    return NextResponse.json({ challengeId, expiresIn });
  } catch (error) {
    console.error(error);
    const details = error instanceof Error ? error.message : typeof error === "string" ? error : "Unknown error";

    if (process.env.NODE_ENV !== "production") {
      return NextResponse.json(
        {
          error: "Failed to generate OTP. Please try again.",
          details,
        },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { error: "Failed to generate OTP. Please try again." },
      { status: 400 },
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminAuth } from "@/lib/firebase/admin";
import { createOtp } from "@/lib/otp-store";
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
    const { otp, challengeId, expiresIn } = createOtp(decoded.uid);

    const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
    if (webhookUrl) {
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: `Argent AI OTP for ${decoded.email ?? decoded.uid}: **${otp}** (expires ${expiresIn}s)`,
        }),
      });
    }

    return NextResponse.json({ challengeId, expiresIn });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Failed to generate OTP. Please try again." },
      { status: 400 },
    );
  }
}

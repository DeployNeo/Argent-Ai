import { NextResponse } from "next/server";
import { readOtpSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await readOtpSession();
  return NextResponse.json({ otpVerified: Boolean(session?.otpVerified) });
}

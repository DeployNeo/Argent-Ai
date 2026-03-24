import { NextResponse } from "next/server";
import { clearOtpSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST() {
  await clearOtpSession();
  return NextResponse.json({ success: true });
}

import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const COOKIE_NAME = "argent_otp_session";

function getSessionKeyBytes() {
  const secret = process.env.APP_SESSION_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error("APP_SESSION_SECRET must be set (32+ characters).");
  }
  return new TextEncoder().encode(secret);
}

export async function setOtpSession(uid: string) {
  const token = await new SignJWT({ uid, otpVerified: true })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSessionKeyBytes());

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearOtpSession() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function readOtpSession() {
  const secret = process.env.APP_SESSION_SECRET?.trim();
  if (!secret || secret.length < 32) {
    return null;
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret));
    return payload as { uid: string; otpVerified: boolean };
  } catch {
    return null;
  }
}

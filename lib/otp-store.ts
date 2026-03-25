import crypto from "node:crypto";
import { getAdminFirestore } from "@/lib/firebase/admin";

const OTP_TTL_MS = 90_000;
const MAX_RETRIES = 4;
const COLLECTION = "otp_challenges";

function hashOtp(otp: string) {
  return crypto.createHash("sha256").update(otp).digest("hex");
}

type OtpRecord = {
  otpHash: string;
  uid: string;
  expiresAt: number;
  retries: number;
};

// Dev fallback: if Firestore is misconfigured or unavailable, allow OTP auth anyway.
const otpStoreFallback = new Map<string, OtpRecord>();

export async function createOtp(uid: string) {
  const otp = crypto.randomInt(100000, 999999).toString();
  const challengeId = crypto.randomBytes(20).toString("hex");
  const expiresAt = Date.now() + OTP_TTL_MS;

  try {
    const db = await getAdminFirestore();
    const ref = db.collection(COLLECTION).doc(challengeId);

    await ref.set(
      {
        uid,
        otpHash: hashOtp(otp),
        expiresAt,
        retries: 0,
        createdAt: Date.now(),
      },
      { merge: true },
    );
  } catch {
    otpStoreFallback.set(challengeId, {
      uid,
      otpHash: hashOtp(otp),
      expiresAt,
      retries: 0,
    });
  }

  return { otp, challengeId, expiresIn: Math.floor(OTP_TTL_MS / 1000) };
}

export async function verifyOtp(
  challengeId: string,
  otp: string,
  uid: string,
) {
  try {
    const db = await getAdminFirestore();
    const ref = db.collection(COLLECTION).doc(challengeId);
    const doc = await ref.get();

    if (!doc.exists) return { ok: false, reason: "invalid" as const };
    const record = doc.data() as {
      uid?: string;
      otpHash?: string;
      expiresAt?: number;
      retries?: number;
    };

    if (!record.uid || record.uid !== uid) return { ok: false, reason: "invalid" as const };
    if (typeof record.expiresAt !== "number" || Date.now() > record.expiresAt) {
      await ref.delete().catch(() => {});
      return { ok: false, reason: "expired" as const };
    }

    const retries = typeof record.retries === "number" ? record.retries : 0;
    if (retries >= MAX_RETRIES) {
      await ref.delete().catch(() => {});
      return { ok: false, reason: "blocked" as const };
    }

    if (!record.otpHash || hashOtp(otp) !== record.otpHash) {
      const nextRetries = retries + 1;
      const remainingRetries = Math.max(0, MAX_RETRIES - nextRetries);
      if (nextRetries >= MAX_RETRIES) {
        await ref.delete().catch(() => {});
      } else {
        await ref.update({ retries: nextRetries }).catch(() => {});
      }
      return { ok: false, reason: "wrong" as const, remainingRetries };
    }

    await ref.delete().catch(() => {});
    return { ok: true as const };
  } catch {
    const record = otpStoreFallback.get(challengeId);
    if (!record) return { ok: false, reason: "invalid" as const };
    if (record.uid !== uid) return { ok: false, reason: "invalid" as const };
    if (Date.now() > record.expiresAt) {
      otpStoreFallback.delete(challengeId);
      return { ok: false, reason: "expired" as const };
    }
    if (record.retries >= MAX_RETRIES) {
      otpStoreFallback.delete(challengeId);
      return { ok: false, reason: "blocked" as const };
    }

    if (hashOtp(otp) !== record.otpHash) {
      record.retries += 1;
      const remainingRetries = Math.max(0, MAX_RETRIES - record.retries);
      if (remainingRetries <= 0) otpStoreFallback.delete(challengeId);
      return { ok: false, reason: "wrong" as const, remainingRetries };
    }

    otpStoreFallback.delete(challengeId);
    return { ok: true as const };
  }
}

import crypto from "node:crypto";

type OtpRecord = {
  otpHash: string;
  uid: string;
  expiresAt: number;
  retries: number;
};

const otpStore = new Map<string, OtpRecord>();
const OTP_TTL_MS = 90_000;
const MAX_RETRIES = 4;

function hashOtp(otp: string) {
  return crypto.createHash("sha256").update(otp).digest("hex");
}

export function createOtp(uid: string) {
  const otp = crypto.randomInt(100000, 999999).toString();
  const challengeId = crypto.randomBytes(20).toString("hex");

  otpStore.set(challengeId, {
    uid,
    otpHash: hashOtp(otp),
    expiresAt: Date.now() + OTP_TTL_MS,
    retries: 0,
  });

  return { otp, challengeId, expiresIn: Math.floor(OTP_TTL_MS / 1000) };
}

export function verifyOtp(challengeId: string, otp: string, uid: string) {
  const record = otpStore.get(challengeId);
  if (!record) return { ok: false, reason: "invalid" as const };
  if (record.uid !== uid) return { ok: false, reason: "invalid" as const };
  if (Date.now() > record.expiresAt) {
    otpStore.delete(challengeId);
    return { ok: false, reason: "expired" as const };
  }
  if (record.retries >= MAX_RETRIES) {
    otpStore.delete(challengeId);
    return { ok: false, reason: "blocked" as const };
  }

  if (hashOtp(otp) !== record.otpHash) {
    record.retries += 1;
    const remainingRetries = MAX_RETRIES - record.retries;
    if (remainingRetries <= 0) otpStore.delete(challengeId);
    return { ok: false, reason: "wrong" as const, remainingRetries };
  }

  otpStore.delete(challengeId);
  return { ok: true as const };
}

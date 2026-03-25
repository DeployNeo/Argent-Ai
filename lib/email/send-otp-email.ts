import nodemailer from "nodemailer";

let cachedTransport:
  | nodemailer.Transporter
  | null = null;

function requireEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not configured.`);
  return value;
}

function getTransport() {
  if (cachedTransport) return cachedTransport;

  const smtpHost = requireEnv("SMTP_HOST");
  const smtpPort = Number(process.env.SMTP_PORT ?? "587");
  const smtpUser = requireEnv("SMTP_USER");
  const smtpPass = requireEnv("SMTP_PASS");

  cachedTransport = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    auth: { user: smtpUser, pass: smtpPass },
  });

  return cachedTransport;
}

export async function sendOtpEmail(params: {
  to: string;
  otp: string;
  expiresIn: number;
}) {
  const { to, otp, expiresIn } = params;
  const smtpUser = process.env.SMTP_USER?.trim() || "";
  const smtpFrom = process.env.SMTP_FROM?.trim() || "";
  // If SMTP_FROM is left as a placeholder (like "your-email@gmail.com"),
  // many providers will reject it. Fall back to SMTP_USER in that case.
  const from = !smtpFrom || /your-email|example@/i.test(smtpFrom) ? smtpUser : smtpFrom;

  const transporter = getTransport();

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif;background:#0b0b10;color:#eaeaf2;">
    <div style="max-width:560px;margin:0 auto;padding:22px;">
      <div style="background:#121225;border:1px solid rgba(255,255,255,0.08);border-radius:16px;padding:22px;">
        <h2 style="margin:0 0 10px;font-size:18px;">Argent AI verification code</h2>
        <p style="margin:0 0 18px;color:rgba(234,234,242,0.78);font-size:14px;line-height:1.5;">
          Enter this code to finish signing in. It expires in <b>${expiresIn}s</b>.
        </p>
        <div style="font-size:28px;letter-spacing:0.22em;font-weight:700;margin:14px 0;padding:14px 16px;background:rgba(255,255,255,0.04);border-radius:12px;">
          ${otp}
        </div>
        <p style="margin:16px 0 0;color:rgba(234,234,242,0.66);font-size:12px;line-height:1.5;">
          If you didn’t request this, you can ignore this email.
        </p>
      </div>
      <p style="margin:14px 4px 0;color:rgba(234,234,242,0.55);font-size:12px;">
        Argent AI
      </p>
    </div>
  </body>
</html>`;

  const text = `Argent AI verification code: ${otp}\n\nExpires in: ${expiresIn}s\n\nIf you didn't request it, ignore this email.`;

  await transporter.sendMail({
    from: from || undefined,
    to,
    subject: "Argent AI verification code",
    text,
    html,
  });
}


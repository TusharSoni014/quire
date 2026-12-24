import "server-only";

import { createHash, randomBytes } from "node:crypto";

import nodemailer from "nodemailer";

import { db } from "@/lib/db";
import { ApiError } from "@/lib/http";

const LINK_LIFETIME_MS = 24 * 60 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Emails a fresh confirmation link and retires any earlier one. */
export async function sendVerification(user: { id: string; email: string; name: string | null }) {
  const recent = await db.emailVerification.findFirst({
    where: { userId: user.id, createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_MS) } },
    select: { id: true },
  });
  if (recent) {
    throw new ApiError(429, "TOO_SOON", "We just sent a link. Wait a minute before asking for another.");
  }

  const token = randomBytes(32).toString("hex");
  await db.emailVerification.deleteMany({ where: { userId: user.id } });
  const record = await db.emailVerification.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + LINK_LIFETIME_MS),
    },
  });

  try {
    await deliver(user, `${process.env.NEXTAUTH_URL}/verify?token=${token}`);
  } catch (error) {
    console.error("Verification email failed", error);
    // Without this the cooldown would block an immediate retry.
    await db.emailVerification.delete({ where: { id: record.id } });
    throw new ApiError(502, "EMAIL_FAILED", "We couldn't send the confirmation email. Try again.");
  }
}

async function deliver(user: { email: string; name: string | null }, link: string) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, EMAIL_FROM } = process.env;

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASSWORD || !EMAIL_FROM) {
    if (process.env.NODE_ENV === "production") throw new Error("SMTP is not configured.");
    console.info(`\n[quire] No SMTP settings, so here is the link for ${user.email}:\n${link}\n`);
    return;
  }

  const port = Number(SMTP_PORT ?? 465);
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
  });

  await transport.sendMail({
    from: EMAIL_FROM,
    to: user.email,
    subject: "Confirm your email for Quire",
    text: `Hi ${user.name ?? "there"},\n\nConfirm your email to start writing in Quire:\n${link}\n\nThe link works for 24 hours. If you didn't sign up, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#17211d;max-width:480px">
<p>Confirm your email to start writing in Quire.</p>
<p><a href="${link}" style="display:inline-block;background:#0f6b52;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px">Confirm email</a></p>
<p style="color:#5c6963">The link works for 24 hours. If you didn't sign up, you can ignore this email.</p>
</div>`,
  });
}

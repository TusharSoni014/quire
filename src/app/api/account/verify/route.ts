import { db } from "@/lib/db";
import { ApiError, publicRoute, readJson } from "@/lib/http";
import { verifySchema } from "@/lib/validation";
import { hashToken } from "@/lib/verification";

export const POST = publicRoute(async (request) => {
  const { token } = await readJson(request, verifySchema);

  const record = await db.emailVerification.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { userId: true, expiresAt: true, user: { select: { email: true } } },
  });
  if (!record || record.expiresAt < new Date()) {
    throw new ApiError(410, "LINK_EXPIRED", "This link has expired or was already used.");
  }

  await db.$transaction([
    db.user.update({ where: { id: record.userId }, data: { emailVerified: new Date() } }),
    db.emailVerification.deleteMany({ where: { userId: record.userId } }),
  ]);

  return Response.json({ email: record.user.email });
});

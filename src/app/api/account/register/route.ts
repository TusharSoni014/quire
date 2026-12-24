import { hash } from "bcryptjs";

import { db } from "@/lib/db";
import { ApiError, publicRoute, readJson } from "@/lib/http";
import { registerSchema } from "@/lib/validation";
import { sendVerification } from "@/lib/verification";

export const POST = publicRoute(async (request) => {
  const { name, email, password } = await readJson(request, registerSchema);

  const existing = await db.user.findUnique({
    where: { email },
    select: { id: true, emailVerified: true, accounts: { select: { provider: true } } },
  });
  if (existing?.accounts.length) {
    throw new ApiError(409, "USE_GOOGLE", "This email already signs in with Google. Use Google instead.");
  }
  if (existing?.emailVerified) {
    throw new ApiError(409, "EMAIL_TAKEN", "An account with this email already exists. Sign in instead.");
  }

  // Nobody has confirmed this address yet, so signing up again starts over.
  const passwordHash = await hash(password, 12);
  const user = await db.user.upsert({
    where: { email },
    create: { name, email, passwordHash },
    update: { name, passwordHash },
    select: { id: true, name: true, email: true },
  });
  await sendVerification(user);

  return Response.json({ email }, { status: 201 });
});

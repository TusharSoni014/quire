import { db } from "@/lib/db";
import { publicRoute, readJson } from "@/lib/http";
import { emailOnlySchema } from "@/lib/validation";
import { sendVerification } from "@/lib/verification";

export const POST = publicRoute(async (request) => {
  const { email } = await readJson(request, emailOnlySchema);

  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true, emailVerified: true, passwordHash: true },
  });
  if (user?.passwordHash && !user.emailVerified) await sendVerification(user);

  return Response.json({ email });
});

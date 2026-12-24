import { after } from "next/server";

import { db } from "@/lib/db";
import { listShares, requireAccess } from "@/lib/documents";
import { ApiError, readJson, userRoute } from "@/lib/http";
import { announceAccessChange } from "@/lib/live/server";
import { createShareSchema } from "@/lib/validation";

type Params = { id: string };

export const GET = userRoute<Params>(async ({ user, params }) => {
  await requireAccess(params.id, user.id, "read");
  return Response.json(await listShares(params.id));
});

export const POST = userRoute<Params>(async ({ request, user, params }) => {
  const { document } = await requireAccess(params.id, user.id, "share");
  const { email, role } = await readJson(request, createShareSchema);
  if (email === user.email) {
    throw new ApiError(400, "SHARE_WITH_SELF", "You already have access to this document.");
  }

  const person = await db.user.findFirst({
    where: { email, emailVerified: { not: null } },
    select: { id: true },
  });
  if (!person) {
    throw new ApiError(
      404,
      "NO_ACCOUNT",
      "Nobody on Quire uses that email yet. Ask them to sign up, then share again.",
    );
  }

  if (person.id === document.ownerId) {
    throw new ApiError(400, "SHARE_WITH_OWNER", "That person owns this document.");
  }

  await db.documentShare.upsert({
    where: { documentId_userId: { documentId: params.id, userId: person.id } },
    create: { documentId: params.id, userId: person.id, role },
    update: { role },
  });
  after(() => announceAccessChange(params.id, person.id));
  return Response.json(await listShares(params.id), { status: 201 });
});

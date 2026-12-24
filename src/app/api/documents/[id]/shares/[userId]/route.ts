import { after } from "next/server";

import { db } from "@/lib/db";
import { listShares, requireAccess } from "@/lib/documents";
import { ApiError, readJson, userRoute } from "@/lib/http";
import { announceAccessChange } from "@/lib/live/server";
import { updateShareSchema } from "@/lib/validation";

type Params = { id: string; userId: string };

export const PATCH = userRoute<Params>(async ({ request, user, params }) => {
  await requireAccess(params.id, user.id, "share");
  if (params.userId === user.id) {
    throw new ApiError(400, "OWN_ROLE", "Ask someone else who manages this document to change your access.");
  }
  const { role } = await readJson(request, updateShareSchema);
  await db.documentShare.updateMany({
    where: { documentId: params.id, userId: params.userId },
    data: { role },
  });
  after(() => announceAccessChange(params.id, params.userId));
  return Response.json(await listShares(params.id));
});

export const DELETE = userRoute<Params>(async ({ user, params }) => {
  // People can always remove themselves; removing anyone else is up to those who manage the document.
  await requireAccess(params.id, user.id, params.userId === user.id ? "read" : "share");
  await db.documentShare.deleteMany({
    where: { documentId: params.id, userId: params.userId },
  });
  after(() => announceAccessChange(params.id, params.userId));
  return new Response(null, { status: 204 });
});

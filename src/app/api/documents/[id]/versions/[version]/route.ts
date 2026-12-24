import { db } from "@/lib/db";
import { requireAccess } from "@/lib/documents";
import { ApiError, userRoute } from "@/lib/http";

export const GET = userRoute<{ id: string; version: string }>(async ({ user, params }) => {
  await requireAccess(params.id, user.id, "history");
  const version = /^\d{1,9}$/.test(params.version) ? Number(params.version) : 0;
  const found =
    (await db.documentVersion.findUnique({
      where: { documentId_version: { documentId: params.id, version } },
      select: { content: true },
    })) ?? (await db.document.findFirst({ where: { id: params.id, version }, select: { content: true } }));
  if (!found) throw new ApiError(404, "NO_VERSION", "That version isn't kept.");
  // A saved version never changes, so the browser may keep it.
  return Response.json(found, { headers: { "Cache-Control": "private, max-age=3600", Vary: "Cookie" } });
});

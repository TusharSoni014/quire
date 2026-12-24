import { db } from "@/lib/db";
import { person, requireAccess } from "@/lib/documents";
import { userRoute } from "@/lib/http";

const MOST_SHOWN = 100;

export const GET = userRoute<{ id: string }>(async ({ user, params }) => {
  await requireAccess(params.id, user.id, "history");
  const [versions, current] = await Promise.all([
    db.documentVersion.findMany({
      where: { documentId: params.id },
      orderBy: { version: "desc" },
      take: MOST_SHOWN,
      select: { version: true, createdAt: true, savedBy: person },
    }),
    db.document.findUniqueOrThrow({
      where: { id: params.id },
      select: { version: true, updatedAt: true, lastEditedBy: person },
    }),
  ]);
  // A document that was never changed has no history yet, only what it is now.
  const isListed = versions.some(({ version }) => version >= current.version);
  return Response.json(
    isListed
      ? versions
      : [{ version: current.version, createdAt: current.updatedAt, savedBy: current.lastEditedBy }, ...versions],
  );
});

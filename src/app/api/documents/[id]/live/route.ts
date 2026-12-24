import { db } from "@/lib/db";
import { requireAccess } from "@/lib/documents";
import { userRoute } from "@/lib/http";
import { joinTicket, live, roomFor } from "@/lib/live/server";

/**
 * Where to meet the other people in this document, with a ticket to get in. Asked
 * again on every connection, so access is checked each time.
 */
export const GET = userRoute<{ id: string }>(async ({ user, params }) => {
  const { role } = await requireAccess(params.id, user.id, "read");
  if (!live) return Response.json(null);

  // The room is named by the server, so nobody can mix two histories of one document.
  const row = await db.document.findUniqueOrThrow({
    where: { id: params.id },
    select: { version: true, stateVersion: true, stateOrigin: true },
  });
  const origin = row.stateVersion === row.version && row.stateOrigin !== null ? row.stateOrigin : row.version;
  const room = roomFor(params.id, origin);
  return Response.json(
    { url: live.url, room, origin, ticket: await joinTicket(room, user, role) },
    { headers: { "Cache-Control": "no-store" } },
  );
});

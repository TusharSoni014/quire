import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { person, requireAccess } from "@/lib/documents";
import { ApiError, readJson, userRoute } from "@/lib/http";
import { createCommentSchema } from "@/lib/validation";

type Params = { id: string };

const shown = { id: true, body: true, createdAt: true, author: person } as const;

export const GET = userRoute<Params>(async ({ user, params }) => {
  await requireAccess(params.id, user.id, "read");
  const threads = await db.comment.findMany({
    where: { documentId: params.id, parentId: null },
    orderBy: { createdAt: "asc" },
    select: {
      ...shown,
      quote: true,
      anchor: true,
      resolvedAt: true,
      resolvedBy: person,
      replies: { orderBy: { createdAt: "asc" }, select: shown },
    },
  });
  return Response.json(threads);
});

export const POST = userRoute<Params>(async ({ request, user, params }) => {
  await requireAccess(params.id, user.id, "comment");
  const input = await readJson(request, createCommentSchema);

  if ("parentId" in input) {
    const parent = await db.comment.findFirst({
      where: { id: input.parentId, documentId: params.id, parentId: null },
      select: { id: true, resolvedAt: true },
    });
    if (!parent) throw new ApiError(404, "NO_COMMENT", "That comment was deleted.");
    const [reply] = await db.$transaction([
      db.comment.create({
        data: { documentId: params.id, authorId: user.id, parentId: parent.id, body: input.body },
        select: { id: true },
      }),
      // Someone who answers a resolved comment has more to say about it.
      db.comment.update({ where: { id: parent.id }, data: { resolvedAt: null, resolvedById: null } }),
    ]);
    return Response.json(reply, { status: 201 });
  }

  const comment = await db.comment.create({
    data: {
      documentId: params.id,
      authorId: user.id,
      body: input.body,
      quote: input.quote,
      anchor: input.anchor as Prisma.InputJsonValue,
    },
    select: { id: true },
  });
  return Response.json(comment, { status: 201 });
});

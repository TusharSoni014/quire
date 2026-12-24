import { db } from "@/lib/db";
import { requireAccess } from "@/lib/documents";
import { ApiError, readJson, userRoute } from "@/lib/http";
import { updateCommentSchema } from "@/lib/validation";

type Params = { id: string; commentId: string };

const gone = () => new ApiError(404, "NO_COMMENT", "That comment was deleted.");

/** Resolves a comment, or opens it again. Anyone who may comment can do both. */
export const PATCH = userRoute<Params>(async ({ request, user, params }) => {
  await requireAccess(params.id, user.id, "comment");
  const { resolved } = await readJson(request, updateCommentSchema);
  const { count } = await db.comment.updateMany({
    where: { id: params.commentId, documentId: params.id, parentId: null },
    data: resolved
      ? { resolvedAt: new Date(), resolvedById: user.id }
      : { resolvedAt: null, resolvedById: null },
  });
  if (count === 0) throw gone();
  return new Response(null, { status: 204 });
});

/** People delete their own comments. Those who manage the document can delete any. */
export const DELETE = userRoute<Params>(async ({ user, params }) => {
  const comment = await db.comment.findFirst({
    where: { id: params.commentId, documentId: params.id },
    select: { authorId: true },
  });
  await requireAccess(params.id, user.id, comment?.authorId === user.id ? "comment" : comment ? "moderate" : "read");
  if (!comment) throw gone();
  await db.comment.deleteMany({ where: { id: params.commentId, documentId: params.id } });
  return new Response(null, { status: 204 });
});

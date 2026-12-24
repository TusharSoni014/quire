import { db } from "@/lib/db";
import { copyImages, listDocuments } from "@/lib/documents";
import { collectImageIds, EMPTY_DOCUMENT, parseContent } from "@/lib/editor/schema";
import { fingerprint, notModified, revalidated } from "@/lib/etag";
import { ApiError, readJson, userRoute } from "@/lib/http";
import { createDocumentSchema } from "@/lib/validation";

export const GET = userRoute(async ({ request, user }) => {
  const documents = await listDocuments(user.id);
  const etag = fingerprint([user.id, documents]);
  return notModified(request, etag) ?? Response.json(documents, { headers: revalidated(etag) });
});

export const POST = userRoute(async ({ request, user }) => {
  const input = await readJson(request, createDocumentSchema);
  const content = input.content === undefined ? EMPTY_DOCUMENT : parseContent(input.content);
  if (!content) throw new ApiError(400, "INVALID_CONTENT", "That content can't be opened in the editor.");

  const imageIds = collectImageIds(content);
  const document = await db.document.create({
    data: { title: input.title, content, ownerId: user.id, lastEditedById: user.id },
    select: { id: true },
  });

  if (imageIds.length === 0) return Response.json({ ...document, missingImages: [] }, { status: 201 });
  try {
    const missingImages = await copyImages(imageIds, input.copyImagesFrom, document.id, user.id);
    return Response.json({ ...document, missingImages }, { status: 201 });
  } catch (error) {
    // No half-made copy is left behind.
    await db.document.delete({ where: { id: document.id } });
    throw error;
  }
});

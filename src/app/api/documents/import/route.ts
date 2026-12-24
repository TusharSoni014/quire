import { randomUUID } from "node:crypto";

import { db } from "@/lib/db";
import { ApiError, userRoute } from "@/lib/http";
import { ImportError, importFile } from "@/lib/import-file";
import { IMPORT_MIME_TYPES, MAX_IMPORT_BYTES } from "@/lib/import-rules";
import { deleteFile, isStorageEnabled, putFile } from "@/lib/storage";

export const POST = userRoute(async ({ request, user }) => {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "NO_FILE", "Choose a file to import.");
  if (file.size > MAX_IMPORT_BYTES) {
    throw new ApiError(413, "FILE_TOO_LARGE", "Choose a file smaller than 4 MB.");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const imported = await importFile(file.name, bytes).catch((error: unknown) => {
    if (error instanceof ImportError) throw new ApiError(422, "IMPORT_FAILED", error.message);
    throw error;
  });

  // The original goes to R2 first. If that fails, no half-imported document is left behind.
  const sourceType = IMPORT_MIME_TYPES[imported.extension];
  const sourceKey = isStorageEnabled
    ? `imports/${user.id}/${randomUUID()}.${imported.extension}`
    : null;
  if (sourceKey) await putFile(sourceKey, bytes, sourceType);

  try {
    const document = await db.document.create({
      data: {
        title: imported.title,
        content: imported.content,
        ownerId: user.id,
        lastEditedById: user.id,
        sourceKey,
        sourceName: file.name.slice(0, 255),
        sourceType,
        sourceSize: file.size,
      },
      select: { id: true },
    });
    return Response.json({ ...document, skippedImages: imported.skippedImages }, { status: 201 });
  } catch (error) {
    if (sourceKey) await deleteFile(sourceKey).catch(console.error);
    throw error;
  }
});

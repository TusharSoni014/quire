import { after } from "next/server";

import { fromBase64, toBase64 } from "@/lib/bytes";
import { db } from "@/lib/db";
import { getDocument, requireAccess } from "@/lib/documents";
import { fingerprint, notModified, revalidated } from "@/lib/etag";
import { ApiError, readJson, userRoute } from "@/lib/http";
import { imageFolder } from "@/lib/image-rules";
import { announceAccessChange } from "@/lib/live/server";
import { saveText } from "@/lib/save-document";
import { deleteFile, deleteFolder, isStorageEnabled } from "@/lib/storage";
import { updateDocumentSchema } from "@/lib/validation";

type Params = { id: string };

/** Access is checked every time, but the text is only read when the browser's copy is old. */
export const GET = userRoute<Params>(async ({ request, user, params }) => {
  const etagOf = (details: object) => fingerprint([user.id, details]);

  if (request.headers.has("if-none-match")) {
    const { details } = await getDocument(params.id, user.id, { withContent: false });
    const unchanged = notModified(request, etagOf(details));
    if (unchanged) return unchanged;
  }
  const { details, text } = await getDocument(params.id, user.id, { withContent: true });
  return Response.json(
    { ...details, origin: text!.origin, state: toBase64(text!.state) },
    { headers: revalidated(etagOf(details)) },
  );
});

export const PATCH = userRoute<Params>(async ({ request, user, params }) => {
  const input = await readJson(request, updateDocumentSchema);

  // Titles are saved on their own and never conflict with the text.
  if ("title" in input) {
    await requireAccess(params.id, user.id, "rename");
    const document = await db.document.update({
      where: { id: params.id },
      data: { title: input.title },
      select: { title: true, updatedAt: true },
    });
    return Response.json(document);
  }

  await requireAccess(params.id, user.id, "edit");
  let state: Uint8Array;
  try {
    state = fromBase64(input.state);
  } catch {
    throw new ApiError(400, "INVALID_CONTENT", "That content can't be saved.");
  }
  const { version, missing, history } = await saveText(params.id, user.id, { origin: input.origin, state });
  if (history) {
    // The text is safe by now, so nobody waits for the history. A gap closes
    // itself: each save also writes down the version before it.
    after(() => db.documentVersion.createMany({ data: history, skipDuplicates: true }).catch(console.error));
  }
  return Response.json({ version, missing: toBase64(missing) });
});

export const DELETE = userRoute<Params>(async ({ user, params }) => {
  const { document } = await requireAccess(params.id, user.id, "delete");
  await db.document.delete({ where: { id: params.id } });
  after(() => announceAccessChange(params.id, null));
  // The document is already gone, so a storage problem here is logged, not shown.
  if (isStorageEnabled) {
    await Promise.all([
      document.sourceKey ? deleteFile(document.sourceKey).catch(console.error) : null,
      deleteFolder(imageFolder(params.id)).catch(console.error),
    ]);
  }
  return new Response(null, { status: 204 });
});

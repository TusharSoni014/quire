import { requireAccess } from "@/lib/documents";
import { ApiError, userRoute } from "@/lib/http";
import { detectImageType, IMAGE_ID, imageKey, MAX_IMAGE_BYTES } from "@/lib/image-rules";
import { findFile, isStorageEnabled, putFileOnce } from "@/lib/storage";

type Params = { id: string; imageId: string };

const notFound = () => new ApiError(404, "NO_IMAGE", "This image doesn't exist.");

/** Shows an image. The bucket is private, so every view passes the same access check. */
export const GET = userRoute<Params>(async ({ request, user, params }) => {
  await requireAccess(params.id, user.id, "read");
  if (!IMAGE_ID.test(params.imageId) || !isStorageEnabled) throw notFound();

  // An image never changes, so its id is its version. The browser may keep it,
  // but asks each time, which is when removed access takes effect.
  const headers = { ETag: `"${params.imageId}"`, "Cache-Control": "private, no-cache" };
  if (request.headers.get("if-none-match")?.includes(headers.ETag)) {
    return new Response(null, { status: 304, headers });
  }

  const file = await findFile(imageKey(params.id, params.imageId));
  if (!file) throw notFound();
  return new Response(new Blob([new Uint8Array(file.bytes)]), {
    headers: {
      ...headers,
      "Content-Type": file.contentType ?? "application/octet-stream",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

/** Uploads an image under an id chosen by the browser, so a retry is harmless. */
export const PUT = userRoute<Params>(async ({ request, user, params }) => {
  await requireAccess(params.id, user.id, "edit");
  if (!IMAGE_ID.test(params.imageId)) throw new ApiError(400, "INVALID_IMAGE_ID", "That image id is not valid.");
  if (!isStorageEnabled) throw new ApiError(503, "STORAGE_OFF", "Images can't be stored on this server.");

  const tooLarge = new ApiError(413, "IMAGE_TOO_LARGE", "Choose an image smaller than 4 MB.");
  if (Number(request.headers.get("content-length")) > MAX_IMAGE_BYTES) throw tooLarge;
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > MAX_IMAGE_BYTES) throw tooLarge;

  const type = detectImageType(bytes);
  if (!type) throw new ApiError(415, "NOT_AN_IMAGE", "Use a PNG, JPG, WebP or GIF image.");

  await putFileOnce(imageKey(params.id, params.imageId), bytes, type);
  return new Response(null, { status: 204 });
});

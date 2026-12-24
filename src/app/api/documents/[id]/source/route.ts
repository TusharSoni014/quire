import { requireAccess } from "@/lib/documents";
import { ApiError, userRoute } from "@/lib/http";
import { getFile } from "@/lib/storage";

/** Downloads the original imported file. The bucket is private, so it goes through here. */
export const GET = userRoute<{ id: string }>(async ({ user, params }) => {
  const { document } = await requireAccess(params.id, user.id, "read");
  if (!document.sourceKey) {
    throw new ApiError(404, "NO_SOURCE_FILE", "The original file was not kept for this document.");
  }

  const bytes = await getFile(document.sourceKey);
  return new Response(new Blob([new Uint8Array(bytes)]), {
    headers: {
      "Content-Type": document.sourceType ?? "application/octet-stream",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(document.sourceName ?? "original")}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

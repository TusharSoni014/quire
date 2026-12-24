import "server-only";

import { createHash } from "node:crypto";

/** A short fingerprint: the same data always gives the same one. */
export function fingerprint(data: unknown) {
  return `"${createHash("sha256").update(JSON.stringify(data)).digest("base64url").slice(0, 27)}"`;
}

/** Private to this browser, and checked with the server every time before use. */
export const revalidated = (etag: string) => ({
  ETag: etag,
  "Cache-Control": "private, no-cache",
  // Another person signing in on the same browser must not match this copy.
  Vary: "Cookie",
});

/** An empty "you already have it" answer, or null when the browser's copy is old or missing. */
export function notModified(request: Request, etag: string) {
  if (!request.headers.get("if-none-match")?.includes(etag)) return null;
  return new Response(null, { status: 304, headers: revalidated(etag) });
}

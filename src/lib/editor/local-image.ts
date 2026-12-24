/**
 * A picture this page holds itself, from being added until the page closes.
 * Pictures that were already in the document have no entry: the server has them.
 *
 *   preparing ──ready──▶ local ──uploadStarted──▶ uploading ──uploaded──▶ stored
 *                                    ▲                │
 *                                    └──── failed ◀───┘ uploadFailed
 */
export type LocalImage =
  /** Being fetched or made smaller. There is nothing to show yet. */
  | { status: "preparing" }
  /** Shown from this browser, and uploaded with the next save. */
  | { status: "local"; blob: Blob; url: string }
  | { status: "uploading"; blob: Blob; url: string; progress: number }
  | { status: "failed"; blob: Blob; url: string }
  | { status: "stored"; blob: Blob; url: string };

export type LocalImageEvent =
  | { type: "ready"; blob: Blob; url: string }
  | { type: "uploadStarted" }
  | { type: "progressed"; progress: number }
  | { type: "uploaded" }
  | { type: "uploadFailed" };

export function localImageReducer(image: LocalImage, event: LocalImageEvent): LocalImage {
  if (event.type === "ready") {
    return image.status === "preparing" ? { status: "local", blob: event.blob, url: event.url } : image;
  }
  if (image.status === "preparing") return image;

  const { blob, url } = image;
  switch (event.type) {
    case "uploadStarted":
      return needsUpload(image) ? { status: "uploading", blob, url, progress: 0 } : image;
    case "progressed":
      return image.status === "uploading" ? { ...image, progress: event.progress } : image;
    case "uploaded":
      return image.status === "uploading" ? { status: "stored", blob, url } : image;
    case "uploadFailed":
      return image.status === "uploading" ? { status: "failed", blob, url } : image;
  }
}

/** True when the server does not have this picture and nothing is sending it. */
export function needsUpload(image: LocalImage | undefined) {
  return image?.status === "local" || image?.status === "failed";
}

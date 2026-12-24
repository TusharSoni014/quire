import type { JSONContent } from "@tiptap/core";

import { api } from "@/lib/api";
import { needsUpload } from "@/lib/editor/local-image";
import { collectImageIds } from "@/lib/editor/schema";
import { useEditorStore } from "@/stores/editor-store";

const AT_ONCE = 3;

let turn: Promise<unknown> = Promise.resolve();

/**
 * Sends the pictures in this content that the server does not have, after any
 * that are already on their way. So when it resolves, all of them are there. Pictures
 * that were added and taken out again are never uploaded. If one fails, the
 * others still finish, so trying again only sends what is left.
 */
export function uploadImages(documentId: string, content: JSONContent): Promise<void> {
  const upload = turn.then(() => sendImages(documentId, content));
  turn = upload.catch(() => null);
  return upload;
}

async function sendImages(documentId: string, content: JSONContent) {
  const { images, dispatchImage } = useEditorStore.getState();
  const queue = collectImageIds(content).filter((id) => needsUpload(images[id]));
  let failure: { error: unknown } | null = null;

  const worker = async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      const image = useEditorStore.getState().images[id];
      if (!image || image.status === "preparing") continue;
      dispatchImage(id, { type: "uploadStarted" });
      try {
        await api.uploadImage(documentId, id, image.blob, (progress) =>
          dispatchImage(id, { type: "progressed", progress }),
        );
        dispatchImage(id, { type: "uploaded" });
      } catch (error) {
        dispatchImage(id, { type: "uploadFailed" });
        failure ??= { error };
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  if (failure) throw (failure as { error: unknown }).error;
}

/**
 * Finishes a copy of a document whose pictures the server could not copy by
 * itself. Returns how many could not be found here either.
 */
export async function uploadMissingImages(documentId: string, imageIds: string[]) {
  const { images } = useEditorStore.getState();
  const found = imageIds.flatMap((id) => {
    const image = images[id];
    return image && image.status !== "preparing" ? [{ id, blob: image.blob }] : [];
  });
  await Promise.all(found.map(({ id, blob }) => api.uploadImage(documentId, id, blob)));
  return imageIds.length - found.length;
}

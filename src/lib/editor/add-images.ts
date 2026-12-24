import { Extension, type Editor } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { toast } from "sonner";

import { insertImages, removeImages } from "@/lib/editor/commands";
import { hasPastedText, sortPastedImages, type PastedImage } from "@/lib/editor/pasted-images";
import { ImageError, prepareImage } from "@/lib/editor/prepare-image";
import { useEditorStore } from "@/stores/editor-store";

const MAX_AT_ONCE = 10;
const SLOW_MS = 400;

const isImage = (file: File) => file.type.startsWith("image/");
const count = (images: number) => (images === 1 ? "1 image" : `${images} images`);

/**
 * Puts pictures in the text straight away. They are kept in this browser and
 * uploaded with the next save. `position` is where they were dropped, and
 * otherwise they go where the caret is.
 */
export async function addImageFiles(editor: Editor, files: File[], position?: number) {
  const images = files.filter(isImage);
  if (images.length < files.length) {
    toast.error("Only images can go in here. To open a Word, Markdown or text file, import it from your documents.");
  }
  if (images.length > MAX_AT_ONCE) {
    toast.error(`Add up to ${MAX_AT_ONCE} images at a time.`);
    return;
  }
  if (images.length === 0) return;

  const waiting = `images:${crypto.randomUUID()}`;
  const timer = window.setTimeout(() => toast.loading(`Adding ${count(images.length)}…`, { id: waiting }), SLOW_MS);
  const { session } = useEditorStore.getState();
  const results = await Promise.allSettled(images.map(prepareImage));
  window.clearTimeout(timer);
  toast.dismiss(waiting);
  if (editor.isDestroyed || useEditorStore.getState().session !== session) return;

  const nodes = results.flatMap((result, index) => {
    if (result.status === "rejected") return [];
    const { blob, width, height } = result.value;
    const imageId = crypto.randomUUID();
    useEditorStore.getState().addImage(imageId, blob);
    return [{ imageId, width, height, alt: describeFile(images[index].name) }];
  });
  if (nodes.length > 0) insertImages(editor, nodes, position);

  const failed = results.find((result) => result.status === "rejected");
  if (failed) toast.error(messageFor(failed.reason));
}

/** "team-photo.jpg" says something about the picture. "image.png" does not. */
function describeFile(name: string) {
  const text = name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
  return /^(image|untitled|screenshot|img)?[\s\d()]*$/i.test(text) ? "" : text.slice(0, 200);
}

const messageFor = (error: unknown) =>
  error instanceof ImageError ? error.message : "That image couldn't be added. Try again.";

const collecting = new Set<Promise<void>>();

/** Resolves when no pasted picture is still on its way into this browser. */
export async function imagesCollected() {
  while (collecting.size > 0) await Promise.all(collecting);
}

/** Gets the file of a picture that came in with pasted text, and drops the picture if it can't. */
function collectPastedImage(editor: Editor, { id, source }: PastedImage) {
  const { session, addImage, dispatchImage } = useEditorStore.getState();
  if (useEditorStore.getState().images[id]) return;
  addImage(id, null);

  const work = (async () => {
    const isCurrent = () => !editor.isDestroyed && useEditorStore.getState().session === session;
    try {
      const response = await fetch(source);
      if (!response.ok) throw new ImageError("An image couldn't be copied, so it was left out.");
      const { blob } = await prepareImage(await response.blob());
      if (isCurrent()) dispatchImage(id, { type: "ready", blob, url: URL.createObjectURL(blob) });
    } catch (error) {
      if (!isCurrent()) return;
      removeImages(editor, id);
      toast.error(messageFor(error));
    }
  })();
  collecting.add(work);
  void work.finally(() => collecting.delete(work));
}

/** Pasting and dropping pictures. */
export const ImageFiles = Extension.create<{ documentId: string; isEnabled: boolean }>({
  name: "imageFiles",

  addOptions() {
    return { documentId: "", isEnabled: true };
  },

  addProseMirrorPlugins() {
    const { editor } = this;
    const { documentId, isEnabled } = this.options;

    return [
      new Plugin({
        props: {
          handlePaste(_view, event) {
            const files = [...(event.clipboardData?.files ?? [])];
            if (!isEnabled || !files.some(isImage)) return false;
            // Excel and Word add a picture of the copied text. The text is what was meant.
            const html = event.clipboardData?.getData("text/html");
            if (html && hasPastedText(html)) return false;
            void addImageFiles(editor, files.filter(isImage));
            return true;
          },

          handleDrop(view, event) {
            // Moving something that is already in the text.
            if (event.dataTransfer?.types.includes("application/x-prosemirror-slice")) return false;
            const files = [...(event.dataTransfer?.files ?? [])];
            if (!isEnabled || files.length === 0) return false;
            event.preventDefault();
            const position = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
            void addImageFiles(editor, files, position);
            return true;
          },

          transformPastedHTML(html) {
            const { html: kept, collect, removed } = sortPastedImages(html, documentId);
            if (isEnabled) collect.forEach((image) => collectPastedImage(editor, image));
            if (removed > 0) {
              toast.info(`${count(removed)} from the web left out. Copy the image itself, then paste it here.`);
            }
            return kept;
          },
        },
      }),
    ];
  },
});

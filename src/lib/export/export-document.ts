import type { JSONContent } from "@tiptap/core";

import { collectImageIds } from "@/lib/editor/schema";
import { toMarkdown } from "@/lib/export/markdown";
import type { WordImage } from "@/lib/export/word";
import { imageUrl } from "@/lib/image-rules";
import { useEditorStore } from "@/stores/editor-store";

export type ExportFormat = "pdf" | "word" | "markdown";

/** Makes a file out of what is on the page right now, saved or not. */
export async function exportDocument(
  format: ExportFormat,
  { documentId, title, content }: { documentId: string; title: string; content: JSONContent },
): Promise<{ missingImages: number }> {
  const name = fileName(title);

  if (format === "pdf") {
    const { printContent } = await import("@/lib/export/print");
    await printContent(content, documentId, name, localUrl);
    return { missingImages: 0 };
  }

  const ids = collectImageIds(content);
  const files = new Map<string, Blob>();
  await Promise.all(
    ids.map(async (id) => {
      const file = await imageFile(documentId, id);
      if (file) files.set(id, file);
    }),
  );
  const missingImages = ids.length - files.size;

  if (format === "word") {
    const { toWord } = await import("@/lib/export/word");
    const images = new Map<string, WordImage>();
    for (const [id, file] of files) images.set(id, await forWord(file));
    download(await toWord(content, title, images), `${name}.docx`);
    return { missingImages };
  }

  const paths = new Map([...files].map(([id, file], index) => [id, `images/${index + 1}.${extension(file)}`]));
  const markdown = toMarkdown(content, (id) => paths.get(id) ?? null);
  if (files.size === 0) {
    download(new Blob([markdown], { type: "text/markdown;charset=utf-8" }), `${name}.md`);
    return { missingImages };
  }
  // Markdown can only point at pictures, so they come along in one folder.
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  zip.file(`${name}.md`, markdown);
  for (const [id, file] of files) zip.file(paths.get(id)!, file);
  download(await zip.generateAsync({ type: "blob" }), `${name}.zip`);
  return { missingImages };
}

/** Something every system accepts as a file name. */
export function fileName(title: string) {
  const name = title
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[. ]+|[. ]+$/g, "")
    .slice(0, 100)
    .trim();
  return name || "Untitled document";
}

function localUrl(imageId: string) {
  const image = useEditorStore.getState().images[imageId];
  return image && image.status !== "preparing" ? image.url : null;
}

/** The picture this page holds, or else the one on the server. Null when neither has it. */
async function imageFile(documentId: string, imageId: string): Promise<Blob | null> {
  const local = useEditorStore.getState().images[imageId];
  if (local && local.status !== "preparing") return local.blob;
  try {
    const response = await fetch(imageUrl(documentId, imageId));
    return response.ok ? await response.blob() : null;
  } catch {
    return null;
  }
}

const extension = (file: Blob) => (file.type === "image/jpeg" ? "jpg" : (file.type.split("/")[1] ?? "png"));

/** Older versions of Word can't open WebP pictures, so anything unusual becomes a PNG. */
async function forWord(file: Blob): Promise<WordImage> {
  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;
  let source = file;
  if (file.type !== "image/png" && file.type !== "image/jpeg") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
    source = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture couldn't be converted."))), "image/png"),
    );
  }
  bitmap.close();
  return {
    type: source.type === "image/jpeg" ? "jpg" : "png",
    data: new Uint8Array(await source.arrayBuffer()),
    width,
    height,
  };
}

function download(file: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

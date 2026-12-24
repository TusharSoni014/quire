import type { JSONContent } from "@tiptap/core";
import { generateJSON } from "@tiptap/html/server";
import mammoth from "mammoth";
import { marked } from "marked";

import { documentExtensions, hasText, parseContent } from "@/lib/editor/schema";
import { fileExtension, MAX_IMPORT_BYTES, type ImportExtension } from "@/lib/import-rules";
import { MAX_TITLE_LENGTH } from "@/lib/validation";

/** A problem with the file itself, worded for the person who picked it. */
export class ImportError extends Error {}

export type ImportedFile = {
  title: string;
  content: JSONContent;
  extension: ImportExtension;
  /** Pictures are not supported in the editor, so they are counted and left out. */
  skippedImages: number;
};

export async function importFile(name: string, bytes: Uint8Array): Promise<ImportedFile> {
  const extension = fileExtension(name);
  if (!extension) throw new ImportError("Choose a .docx, .md or .txt file.");
  if (bytes.byteLength === 0) throw new ImportError("That file is empty.");
  if (bytes.byteLength > MAX_IMPORT_BYTES) throw new ImportError("Choose a file smaller than 4 MB.");

  const { raw, skippedImages } = await convert(extension, bytes);
  const content = parseContent(raw);
  if (!content || !hasText(content)) throw new ImportError("That file has no text to import.");

  return { title: titleFrom(name), content, extension, skippedImages };
}

async function convert(extension: ImportExtension, bytes: Uint8Array) {
  switch (extension) {
    case "txt":
      return { raw: textToDocument(decode(bytes)), skippedImages: 0 };

    case "md": {
      const html = await marked.parse(decode(bytes), { gfm: true });
      return { raw: generateJSON(html, documentExtensions), skippedImages: countImages(html) };
    }

    case "docx": {
      const html = await docxToHtml(bytes);
      return { raw: generateJSON(html, documentExtensions), skippedImages: countImages(html) };
    }
  }
}

async function docxToHtml(bytes: Uint8Array) {
  try {
    const result = await mammoth.convertToHtml(
      { buffer: Buffer.from(bytes) },
      {
        // Mammoth leaves underlines out unless asked.
        styleMap: ["u => u"],
        convertImage: mammoth.images.imgElement(async () => ({ src: "" })),
      },
    );
    return result.value;
  } catch {
    throw new ImportError("That .docx could not be read. It may be damaged or password-protected.");
  }
}

function decode(bytes: Uint8Array) {
  if (bytes.includes(0)) throw new ImportError("That file doesn't look like text.");
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Older Windows editors save text in this encoding.
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

function textToDocument(text: string): JSONContent {
  const lines = text.trimEnd().split(/\r\n|\r|\n/);
  return {
    type: "doc",
    content: lines.map((line) => ({
      type: "paragraph",
      ...(line ? { content: [{ type: "text", text: line }] } : {}),
    })),
  };
}

function countImages(html: string) {
  return html.match(/<img\b/gi)?.length ?? 0;
}

function titleFrom(name: string) {
  const withoutExtension = name.replace(/\.[^.]+$/, "").trim();
  return withoutExtension.slice(0, MAX_TITLE_LENGTH) || "Untitled document";
}

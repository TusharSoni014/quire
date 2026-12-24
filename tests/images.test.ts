// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { insertImages, removeImages, startWriting } from "@/lib/editor/commands";
import { localImageReducer, needsUpload, type LocalImage } from "@/lib/editor/local-image";
import { sortPastedImages } from "@/lib/editor/pasted-images";
import { previewOf } from "@/lib/editor/preview";
import { collectImageIds, documentExtensions, parseContent } from "@/lib/editor/schema";
import { detectImageType, imageUrl, parseImageUrl } from "@/lib/image-rules";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const image = (imageId: unknown) => ({ type: "image", attrs: { imageId, alt: "", width: 10, height: 5 } });
const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const doc = (...content: object[]) => ({ type: "doc", content });

describe("pictures in a document", () => {
  it("accepts a picture by its id and refuses anything else", () => {
    expect(parseContent(doc(image(A)))).not.toBeNull();
    expect(parseContent(doc(image("../../secrets")))).toBeNull();
    expect(parseContent(doc(image(null)))).toBeNull();
    expect(parseContent(doc({ type: "image", attrs: { src: "https://example.com/tracker.gif" } }))).toBeNull();
  });

  it("lists each picture once, also inside lists and quotes", () => {
    const quote = { type: "blockquote", content: [image(B), image(A)] };
    expect(collectImageIds(doc(image(A), quote))).toEqual([A, B]);
  });

  it("puts a picture at the caret and leaves room to keep writing below it", () => {
    const editor = new Editor({ extensions: documentExtensions, content: doc(paragraph("Hello")) });
    editor.commands.setTextSelection(6);
    insertImages(editor, [
      { imageId: A, width: 10, height: 5, alt: "" },
      { imageId: B, width: 10, height: 5, alt: "" },
    ]);
    expect(editor.getJSON().content?.map((node) => node.type)).toEqual(["paragraph", "image", "image", "paragraph"]);
    editor.commands.insertContent("after");
    expect(editor.getJSON().content?.at(-1)).toEqual(paragraph("after"));

    removeImages(editor, A);
    expect(collectImageIds(editor.getJSON())).toEqual([B]);
    editor.destroy();
  });
});

describe("a document that starts with a picture", () => {
  it("opens with the caret in the text, so typing can't replace the picture", () => {
    const editor = new Editor({ extensions: documentExtensions, content: doc(image(A), paragraph("Hello")) });
    let updates = 0;
    editor.on("update", () => (updates += 1));
    startWriting(editor);
    expect(updates).toBe(0);
    editor.commands.insertContent("Oh. ");
    expect(editor.getJSON().content?.map((node) => node.type)).toEqual(["image", "paragraph"]);
    expect(editor.getText()).toContain("Oh. Hello");
    editor.destroy();
  });

  it("keeps a selected picture when another one is added", () => {
    const editor = new Editor({ extensions: documentExtensions, content: doc(image(A), paragraph("Hello")) });
    editor.commands.setNodeSelection(0);
    insertImages(editor, [{ imageId: B, width: 10, height: 5, alt: "" }]);
    expect(collectImageIds(editor.getJSON())).toEqual([A, B]);
    editor.destroy();
  });
});

describe("a picture's upload", () => {
  const blob = new Blob(["x"]);
  const local: LocalImage = { status: "local", blob, url: "blob:1" };

  it("goes up once, and again only after it failed", () => {
    expect(needsUpload(local)).toBe(true);
    const uploading = localImageReducer(local, { type: "uploadStarted" });
    expect(needsUpload(uploading)).toBe(false);
    expect(needsUpload(localImageReducer(uploading, { type: "uploadFailed" }))).toBe(true);
    const stored = localImageReducer(uploading, { type: "uploaded" });
    expect(needsUpload(stored)).toBe(false);
    expect(localImageReducer(stored, { type: "uploadStarted" })).toBe(stored);
  });

  it("keeps showing the same file from start to finish", () => {
    const states = [{ type: "uploadStarted" }, { type: "progressed", progress: 60 }, { type: "uploaded" }] as const;
    const end = states.reduce<LocalImage>(localImageReducer, local);
    expect(end).toEqual({ status: "stored", blob, url: "blob:1" });
  });
});

describe("pasted pictures", () => {
  it("keeps ones from this document, collects ones from elsewhere, and drops links to the web", () => {
    const html = [
      `<p>Text</p><img data-image-id="${A}" src="${imageUrl("doc1", A)}">`,
      `<img data-image-id="${B}" src="${imageUrl("doc2", B)}">`,
      `<img src="data:image/png;base64,AAAA">`,
      `<img src="https://example.com/a.png">`,
    ].join("");
    const result = sortPastedImages(html, "doc1");
    expect(result.removed).toBe(1);
    expect(result.collect.map(({ source }) => source)).toEqual([imageUrl("doc2", B), "data:image/png;base64,AAAA"]);
    expect(result.html).not.toContain("example.com");
    expect(result.html).not.toContain("base64");
  });

  it("reads only addresses that Quire made", () => {
    expect(parseImageUrl(`https://quire.test${imageUrl("doc1", A)}`)).toEqual({ documentId: "doc1", imageId: A });
    expect(parseImageUrl("https://quire.test/api/documents/doc1/images/nope")).toBeNull();
  });
});

describe("what counts as an image", () => {
  const bytes = (...start: number[]) => new Uint8Array([...start, ...new Array(12).fill(0)]);
  it("goes by the content of the file, not its name", () => {
    expect(detectImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(detectImageType(bytes(0xff, 0xd8, 0xff))).toBe("image/jpeg");
    expect(detectImageType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(detectImageType(new Uint8Array())).toBeNull();
  });
});

describe("the lines on a document's cover", () => {
  it("shows headings, text, list items and pictures in order, and skips empty lines", () => {
    const list = { type: "bulletList", content: [{ type: "listItem", content: [paragraph("Ferns")] }] };
    const blocks = [
      { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Plan" }] },
      { type: "paragraph" },
      paragraph("First"),
      image(A),
      list,
    ];
    expect(previewOf(blocks)).toEqual([
      { kind: "heading", text: "Plan" },
      { kind: "text", text: "First" },
      { kind: "image", text: "" },
      { kind: "item", text: "Ferns" },
    ]);
  });

  it("stays small however long the document is", () => {
    const lines = previewOf(Array.from({ length: 50 }, () => paragraph("word ".repeat(500))));
    expect(lines.length).toBeLessThan(12);
    expect(lines[0].text.length).toBeLessThan(200);
  });
});

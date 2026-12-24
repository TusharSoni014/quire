import type { JSONContent } from "@tiptap/core";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";

import { importFile } from "@/lib/import-file";
import { MAX_IMPORT_BYTES } from "@/lib/import-rules";

const bytes = (text: string) => new TextEncoder().encode(text);

function find(content: JSONContent, text: string): JSONContent | undefined {
  if (content.text === text) return content;
  for (const child of content.content ?? []) {
    const match = find(child, text);
    if (match) return match;
  }
}

async function docx(body: string) {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
  );
  return zip.generateAsync({ type: "uint8array" });
}

describe("importing a file", () => {
  it("keeps Markdown headings, lists and emphasis", async () => {
    const { title, content } = await importFile(
      "Trip plan.md",
      bytes("# Lisbon\n\nBring **water** and *maps*.\n\n- Tram\n- Castle\n\n1. Eat\n"),
    );
    expect(title).toBe("Trip plan");
    expect(content.content?.map((node) => node.type)).toEqual([
      "heading",
      "paragraph",
      "bulletList",
      "orderedList",
    ]);
    expect(find(content, "water")?.marks).toEqual([{ type: "bold" }]);
    expect(find(content, "maps")?.marks).toEqual([{ type: "italic" }]);
  });

  it("keeps bold and underline from a Word file", async () => {
    const file = await docx(
      `<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Agreed</w:t></w:r></w:p><w:p><w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t>Signed</w:t></w:r></w:p>`,
    );
    const { content } = await importFile("Contract.docx", file);
    expect(find(content, "Agreed")?.marks).toEqual([{ type: "bold" }]);
    expect(find(content, "Signed")?.marks).toEqual([{ type: "underline" }]);
  });

  it("turns each line of a text file into a paragraph, without reading it as HTML", async () => {
    const { content } = await importFile("notes.TXT", bytes("one\r\n\r\n<b>two</b>\n"));
    expect(content.content).toHaveLength(3);
    expect(find(content, "<b>two</b>")).toBeDefined();
  });

  it("drops scripts and unsafe links hidden in Markdown", async () => {
    const { content } = await importFile(
      "bad.md",
      bytes("Hello <script>alert(1)</script>\n\n[click](javascript:alert(1))\n"),
    );
    const stored = JSON.stringify(content);
    expect(stored).not.toContain("script>");
    expect(stored).not.toContain("javascript:");
  });

  it("counts the images it leaves out", async () => {
    const { skippedImages } = await importFile("pics.md", bytes("Look\n\n![a](a.png) ![b](b.png)\n"));
    expect(skippedImages).toBe(2);
  });

  it.each([
    ["an unsupported type", "photo.png", bytes("x"), "Choose a .docx, .md or .txt file."],
    ["an empty file", "empty.txt", new Uint8Array(), "That file is empty."],
    ["only blank lines", "blank.txt", bytes("\n \n"), "That file has no text to import."],
    ["binary data named .txt", "fake.txt", new Uint8Array([72, 0, 105]), "That file doesn't look like text."],
    ["a broken Word file", "broken.docx", bytes("not a zip"), "That .docx could not be read. It may be damaged or password-protected."],
    ["a file over the limit", "big.txt", new Uint8Array(MAX_IMPORT_BYTES + 1), "Choose a file smaller than 4 MB."],
  ])("refuses %s with a clear reason", async (_case, name, data, message) => {
    await expect(importFile(name, data)).rejects.toThrow(message);
  });
});

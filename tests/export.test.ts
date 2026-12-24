import JSZip from "jszip";
import { describe, expect, it } from "vitest";

import { parseContent } from "@/lib/editor/schema";
import { fileName } from "@/lib/export/export-document";
import { toMarkdown } from "@/lib/export/markdown";
import { toWord } from "@/lib/export/word";
import { importFile } from "@/lib/import-file";

const text = (value: string, ...marks: (string | { type: string; attrs: object })[]) => ({
  type: "text",
  text: value,
  ...(marks.length ? { marks: marks.map((mark) => (typeof mark === "string" ? { type: mark } : mark)) } : {}),
});
const p = (...content: object[]) => ({ type: "paragraph", ...(content.length ? { content } : {}) });
const doc = (...content: object[]) => parseContent({ type: "doc", content })!;
const item = (...content: object[]) => ({ type: "listItem", content });
const link = (href: string) => ({ type: "link", attrs: { href } });

const IMAGE = "3f0c6f0e-8f0a-4a52-9a53-0f3a8d1c2b4e";
const sample = doc(
  { type: "heading", attrs: { level: 1 }, content: [text("Launch plan")] },
  p(text("Some "), text("bold", "bold"), text(" and "), text("both", "bold", "italic"), text(", see "), text("the site", link("https://example.com/a?b=1"))),
  {
    type: "bulletList",
    content: [item(p(text("One"))), item(p(text("Two")), { type: "orderedList", attrs: { start: 3 }, content: [item(p(text("Deep")))] })],
  },
  { type: "blockquote", content: [p(text("Said once.")), p(text("Said twice."))] },
  { type: "codeBlock", content: [text("const a = 1;\nconst b = 2;")] },
  { type: "horizontalRule" },
  { type: "image", attrs: { imageId: IMAGE, alt: "Team photo", width: 40, height: 20 } },
  p(text("नमस्ते दुनिया")),
);

describe("Markdown", () => {
  const write = (...content: object[]) => toMarkdown(doc(...content), () => null);

  it("writes every kind of block", () => {
    expect(toMarkdown(sample, () => "images/1.webp")).toBe(`# Launch plan

Some **bold** and ***both***, see [the site](<https://example.com/a?b=1>)

- One
- Two

  3. Deep

> Said once.
>
> Said twice.

\`\`\`
const a = 1;
const b = 2;
\`\`\`

---

![Team photo](images/1.webp)

नमस्ते दुनिया
`);
  });

  it("keeps signs that Markdown would read as formatting", () => {
    expect(write(p(text("2 * 3 * 4 and snake_case <b>")))).toBe("2 \\* 3 \\* 4 and snake\\_case \\<b>\n");
    expect(write(p(text("# not a heading")))).toBe("\\# not a heading\n");
    expect(write(p(text("1. not a list")))).toBe("1\\. not a list\n");
  });

  it("moves spaces out of the formatting, where Markdown needs them", () => {
    expect(write(p(text("so "), text("very ", "bold"), text("clear")))).toBe("so **very** clear\n");
  });

  it("comes back the same when the file is imported again", async () => {
    const pages = doc(
      { type: "heading", attrs: { level: 2 }, content: [text("A *star* & a #hash")] },
      p(text("Plain, "), text("bold ", "bold"), text("and slanted", "bold", "italic"), text(" 1_000 [x] ~ok~ `tick`")),
      p(text("- not a list")),
      { type: "orderedList", attrs: { start: 4 }, content: [item(p(text("Four"))), item(p(text("Five")))] },
      { type: "blockquote", content: [p(text("Quoted"))] },
      p(text("run"), text("npm test", "code"), text(" and "), text("go", link("https://example.com/(a)"))),
    );
    const { content } = await importFile("notes.md", new TextEncoder().encode(toMarkdown(pages, () => null)));
    expect(content).toEqual(pages);
  });
});

describe("Word", () => {
  it("makes a file Word can open, with the text, lists, links and pictures in it", async () => {
    const png = Uint8Array.from(
      atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="),
      (character) => character.charCodeAt(0),
    );
    const file = await toWord(sample, "Launch plan", new Map([[IMAGE, { type: "png" as const, data: png, width: 40, height: 20 }]]));
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const body = await zip.file("word/document.xml")!.async("string");
    expect(body).toContain("Launch plan");
    expect(body).toContain('w:val="Heading1"');
    expect(body).toContain("नमस्ते दुनिया");
    expect(body).toMatch(/<w:b\/>/);
    expect(body).toContain("<w:numPr>");
    expect(body).toContain("w:drawing");
    expect(await zip.file("word/_rels/document.xml.rels")!.async("string")).toContain("https://example.com/a?b=1");
    expect(await zip.file("word/numbering.xml")!.async("string")).toContain('<w:start w:val="3"/>');
    expect(Object.keys(zip.files).some((name) => name.startsWith("word/media/"))).toBe(true);
  });

  it("leaves out a picture that could not be read", async () => {
    const file = await toWord(sample, "Launch plan", new Map());
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    expect(await zip.file("word/document.xml")!.async("string")).not.toContain("w:drawing");
  });
});

it("gives the file a name that every computer accepts", () => {
  expect(fileName("Q3: plans/ideas?")).toBe("Q3 plans ideas");
  expect(fileName(" ..hidden. ")).toBe("hidden");
  expect(fileName("???")).toBe("Untitled document");
  expect(fileName("योजना")).toBe("योजना");
});

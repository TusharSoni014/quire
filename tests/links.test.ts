// @vitest-environment happy-dom
import { Editor, type JSONContent } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { applyLink, linkAtCaret, removeLink, startLink, toHref } from "@/lib/editor/links";
import { documentExtensions, parseContent } from "@/lib/editor/schema";

const open = (...content: object[]) =>
  new Editor({ extensions: documentExtensions, content: { type: "doc", content: [{ type: "paragraph", content }] } });

/** Each piece of text in the first paragraph, with the address it links to. */
const pieces = (editor: Editor) =>
  (editor.getJSON() as JSONContent).content![0].content!.map(({ text, marks }) => [
    text,
    marks?.find(({ type }) => type === "link")?.attrs?.href ?? null,
  ]);

const site = { type: "text", text: "the site", marks: [{ type: "link", attrs: { href: "https://example.com" } }] };

describe("what someone types as a link", () => {
  it.each([
    ["example.com", "https://example.com"],
    [" https://example.com/a?b=1#c ", "https://example.com/a?b=1#c"],
    ["localhost:3000/login", "https://localhost:3000/login"],
    ["maya@example.com", "mailto:maya@example.com"],
    ["tel:+911234567890", "tel:+911234567890"],
  ])("accepts %s", (typed, href) => expect(toHref(typed)).toBe(href));

  it.each(["", "  ", "hello", "two words.com", "javascript:alert(1)", "data:text/html,x", "https://", "mailto:"])(
    "refuses %j",
    (typed) => expect(toHref(typed)).toBeNull(),
  );
});

describe("links in the text", () => {
  it("links the selected words, and what is typed next is plain", () => {
    const editor = open({ type: "text", text: "Read the plan today" });
    editor.commands.setTextSelection({ from: 6, to: 14 });
    expect(startLink(editor)).toEqual({ href: "", needsText: false });
    applyLink(editor, "https://example.com", "ignored");
    expect(editor.state.storedMarks ?? []).toEqual([]);
    editor.view.dispatch(editor.state.tr.insertText("!"));
    expect(pieces(editor)).toEqual([["Read ", null], ["the plan", "https://example.com"], ["! today", null]]);
    expect(parseContent(editor.getJSON())).toEqual(editor.getJSON());
    editor.destroy();
  });

  it("adds new linked words at the caret", () => {
    const editor = open({ type: "text", text: "See " });
    editor.commands.setTextSelection(5);
    expect(startLink(editor)).toEqual({ href: "", needsText: true });
    applyLink(editor, "https://example.com", "our site");
    expect(pieces(editor)).toEqual([["See ", null], ["our site", "https://example.com"]]);
    editor.destroy();
  });

  it("changes or removes the whole link from a caret inside it", () => {
    const editor = open({ type: "text", text: "See " }, site);
    editor.commands.setTextSelection(8);
    expect(linkAtCaret(editor.state)).toEqual({ href: "https://example.com", from: 5, to: 13 });
    expect(startLink(editor)).toEqual({ href: "https://example.com", needsText: false });
    applyLink(editor, "https://example.org", "");
    expect(pieces(editor)).toEqual([["See ", null], ["the site", "https://example.org"]]);

    editor.commands.setTextSelection(8);
    removeLink(editor);
    expect(pieces(editor)).toEqual([["See the site", null]]);
    editor.destroy();
  });

  it("links everything after Select all, and offers nothing on an empty page", () => {
    const editor = open({ type: "text", text: "Read this" });
    editor.commands.selectAll();
    expect(startLink(editor)).toEqual({ href: "", needsText: false });
    applyLink(editor, "https://example.com", "");
    expect(pieces(editor)).toEqual([["Read this", "https://example.com"]]);
    expect(editor.state.selection.empty).toBe(true);
    editor.commands.clearContent();
    editor.commands.selectAll();
    expect(startLink(editor)).toBeNull();
    editor.destroy();
  });

  it("does not offer a link on a block of code", () => {
    const editor = open({ type: "text", text: "run" });
    editor.commands.setCodeBlock();
    expect(startLink(editor)).toBeNull();
    editor.destroy();
  });
});

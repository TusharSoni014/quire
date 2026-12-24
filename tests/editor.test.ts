// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { writeAtEnd } from "@/lib/editor/commands";
import { documentExtensions, parseContent } from "@/lib/editor/schema";

const endsInList = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Plan" }] },
    {
      type: "bulletList",
      content: [
        { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Book the train" }] }] },
      ],
    },
  ],
};

const open = () => {
  const editor = new Editor({ extensions: documentExtensions, content: endsInList });
  let updates = 0;
  editor.on("update", () => (updates += 1));
  return { editor, updates: () => updates };
};

describe("the editor", () => {
  it("does not change a document just by opening and focusing it", () => {
    const { editor, updates } = open();
    editor.commands.setTextSelection(1);
    editor.commands.focus();
    expect(updates()).toBe(0);
    expect(editor.can().undo()).toBe(false);
    expect(editor.getJSON()).toEqual(parseContent(endsInList));
    editor.destroy();
  });

  it("starts a new line when someone clicks below a list", () => {
    const { editor } = open();
    writeAtEnd(editor);
    expect(editor.getJSON().content?.at(-1)?.type).toBe("paragraph");
    const { length } = editor.getJSON().content!;
    writeAtEnd(editor);
    expect(editor.getJSON().content).toHaveLength(length);
    editor.destroy();
  });
});

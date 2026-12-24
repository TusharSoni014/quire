// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import Collaboration from "@tiptap/extension-collaboration";
import { afterEach, describe, expect, it } from "vitest";

import { CommentMarks, commentPlaces, selectedText, showCommentMarks } from "@/lib/editor/comment-marks";
import { openStates, stateFromContent, TEXT_FIELD } from "@/lib/editor/merge";
import { sharedTextExtensions } from "@/lib/editor/schema";

let editor: Editor;
afterEach(() => editor.destroy());

/** An open document with a comment on the word "train". */
async function commentOnTrain() {
  const text = openStates(
    stateFromContent({
      type: "doc",
      content: ["Before we go", "Book the train today"].map((words) => ({
        type: "paragraph",
        content: [{ type: "text", text: words }],
      })),
    }),
  );
  editor = new Editor({
    element: document.createElement("div"),
    extensions: [...sharedTextExtensions, Collaboration.configure({ document: text, field: TEXT_FIELD }), CommentMarks],
  });
  await new Promise((resolve) => setTimeout(resolve, 20));

  const from = find("train");
  editor.commands.setTextSelection({ from, to: from + 5 });
  const { quote, anchor } = selectedText(editor.state)!;
  expect(quote).toBe("train");
  // Through JSON, as it is when it comes back from the server.
  showCommentMarks(editor, [{ id: "one", quote, anchor: JSON.parse(JSON.stringify(anchor)) }], null);
}

function find(words: string) {
  let at = -1;
  editor.state.doc.descendants((node, position) => {
    const index = node.isText ? node.text!.indexOf(words) : -1;
    if (index >= 0) at = position + index;
  });
  return at;
}

const marked = () =>
  commentPlaces(editor.state).map(({ from, to }) => editor.state.doc.textBetween(from, to));

/** Looks the places up again from what was stored, instead of moving them along. */
const lookUpAgain = async () => {
  await new Promise((resolve) => setTimeout(resolve, 20));
  const { comments } = { comments: stored };
  showCommentMarks(editor, comments, null);
};
let stored: Parameters<typeof showCommentMarks>[1] = [];

describe("the text a comment is about", () => {
  it("is exactly what was selected, first and last letter included", async () => {
    await commentOnTrain();
    expect(marked()).toEqual(["train"]);
  });

  it("stays the same words when text is written before, after and above it", async () => {
    await commentOnTrain();
    const from = find("train");
    editor.commands.setTextSelection({ from, to: from + 5 });
    stored = [{ id: "one", quote: "no such words", anchor: selectedText(editor.state)!.anchor }];

    editor.commands.insertContentAt(find("train") + 5, "s");
    editor.commands.insertContentAt(find("train"), "night ");
    editor.commands.insertContentAt(1, "Early: ");
    expect(marked()).toEqual(["train"]);

    await lookUpAgain();
    expect(editor.getText()).toContain("Early: Before we go");
    expect(editor.getText()).toContain("Book the night trains today");
    expect(marked()).toEqual(["train"]);
  });

  it("is gone when the words are", async () => {
    await commentOnTrain();
    const from = find("train");
    editor.commands.deleteRange({ from, to: from + 5 });
    expect(marked()).toEqual([]);
  });

  it("can start at the very first letter of a line", async () => {
    await commentOnTrain();
    editor.commands.setTextSelection({ from: 1, to: 13 });
    const { quote, anchor } = selectedText(editor.state)!;
    showCommentMarks(editor, [{ id: "two", quote, anchor }], null);
    expect(marked()).toEqual(["Before we go"]);
  });
});

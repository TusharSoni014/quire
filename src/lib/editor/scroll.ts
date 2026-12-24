import type { Editor } from "@tiptap/core";

/** Brings a place in the text to the middle of the screen, without moving the caret. */
export function scrollToPosition(editor: Editor, position: number) {
  const { node } = editor.view.domAtPos(Math.min(position, editor.state.doc.content.size));
  const element = node instanceof Element ? node : node.parentElement;
  element?.scrollIntoView({ block: "center", behavior: "smooth" });
}

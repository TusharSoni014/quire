import { NodeSelection, Selection, TextSelection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/core";

import { ImageNode } from "@/lib/editor/schema";

/** 0 is normal text; 1 to 3 are heading levels. */
export type TextStyle = 0 | 1 | 2 | 3;

export const TEXT_STYLES: { level: TextStyle; name: string; preview: string }[] = [
  { level: 0, name: "Normal text", preview: "text-sm" },
  { level: 1, name: "Heading 1", preview: "text-xl font-semibold" },
  { level: 2, name: "Heading 2", preview: "text-lg font-semibold" },
  { level: 3, name: "Heading 3", preview: "text-base font-semibold" },
];

type ImageAttributes = { imageId: string; width: number; height: number; alt: string };

/**
 * Puts the caret on the first line of text. When a document starts with a
 * picture, the editor would select that picture, and the next key or paste
 * would replace it.
 */
export function startWriting(editor: Editor) {
  const firstText = Selection.findFrom(editor.state.doc.resolve(0), 1, true);
  if (firstText) editor.view.dispatch(editor.state.tr.setSelection(firstText));
  editor.commands.focus(null, { scrollIntoView: false });
}

/**
 * Adds pictures at a position, or at the caret, and leaves the caret on the line
 * after them. A picture that is selected stays, and the new ones go below it.
 */
export function insertImages(editor: Editor, images: ImageAttributes[], position?: number) {
  const nodes = images.map((attrs) => ({ type: ImageNode.name, attrs }));
  const { doc, selection } = editor.state;
  const target =
    position !== undefined
      ? Math.min(position, doc.content.size)
      : selection instanceof NodeSelection
        ? selection.to
        : { from: selection.from, to: selection.to };

  editor
    .chain()
    .insertContentAt(target, nodes)
    .command(({ tr }) => {
      const last = images[images.length - 1].imageId;
      let after: number | null = null;
      tr.doc.descendants((node, at) => {
        if (node.attrs.imageId === last) after = at + node.nodeSize;
      });
      if (after === null) return false;
      // Without a line below it, there would be nowhere to keep writing.
      if (!tr.doc.resolve(after).nodeAfter?.isTextblock) {
        tr.insert(after, editor.schema.nodes.paragraph.create());
      }
      tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView();
      return true;
    })
    .focus()
    .run();
}

/** Takes a picture out of the text, wherever it is. */
export function removeImages(editor: Editor, imageId: string) {
  editor
    .chain()
    .command(({ tr }) => {
      const found: { from: number; to: number }[] = [];
      tr.doc.descendants((node, at) => {
        if (node.attrs.imageId === imageId) found.push({ from: at, to: at + node.nodeSize });
      });
      found.reverse().forEach(({ from, to }) => tr.delete(from, to));
      return true;
    })
    .run();
}

/** For a click below the text: starts a new line after a list or heading. */
export function writeAtEnd(editor: Editor) {
  const chain = editor.chain();
  if (editor.state.doc.lastChild?.type.name !== "paragraph") {
    chain.insertContentAt(editor.state.doc.content.size, { type: "paragraph" });
  }
  chain.focus("end").run();
}

export function setTextStyle(editor: Editor, level: TextStyle) {
  const chain = editor.chain().focus();
  if (level === 0) chain.setParagraph().run();
  else chain.setHeading({ level }).run();
}

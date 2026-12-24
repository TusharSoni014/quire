import { getMarkRange, type Editor } from "@tiptap/core";
import { NodeSelection, Selection, type EditorState } from "@tiptap/pm/state";

/** What the link box needs to know when it opens. */
export type LinkDraft = {
  /** The address the text has now, or nothing for a new link. */
  href: string;
  /** With no text selected, the box also asks for the words to show. */
  needsText: boolean;
};

const EMAIL = /^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/;
const KNOWN_START = /^(https?:\/\/|mailto:|tel:)/i;
const OTHER_START = /^[a-z][a-z\d+.-]*:(?!\d)/i;

/** Turns what someone typed into an address that is safe to open, or null when it isn't one. */
export function toHref(typed: string): string | null {
  const address = typed.trim();
  if (!address || /\s/.test(address)) return null;
  if (EMAIL.test(address)) return `mailto:${address}`;
  if (!KNOWN_START.test(address) && OTHER_START.test(address)) return null;

  const href = KNOWN_START.test(address) ? address : `https://${address}`;
  if (!URL.canParse(href)) return null;
  const { protocol, hostname, pathname } = new URL(href);
  if (protocol === "mailto:" || protocol === "tel:") return pathname ? href : null;
  return hostname === "localhost" || /[^.]\.[^.]/.test(hostname) || hostname.startsWith("[") ? href : null;
}

/** The whole link the caret is in or right beside. */
export function linkAtCaret(state: EditorState): { href: string; from: number; to: number } | null {
  const type = state.schema.marks.link;
  const range = getMarkRange(state.selection.$from, type);
  if (!range) return null;
  const mark = state.doc.resolve(range.from).nodeAfter?.marks.find((each) => each.type === type);
  return mark ? { href: String(mark.attrs.href ?? ""), from: range.from, to: range.to } : null;
}

/** False on a picture or in a block of code, which can't hold links. */
export function canLink({ doc, selection, schema }: EditorState): boolean {
  if (selection instanceof NodeSelection) return false;
  const { link } = schema.marks;
  if (selection.empty) return selection.$from.parent.type.allowsMarkType(link);
  // Several blocks may be selected, up to the whole page. One with words to link is enough.
  let hasWords = false;
  doc.nodesBetween(selection.from, selection.to, (node, _pos, parent) => {
    if (node.isText && parent?.type.allowsMarkType(link)) hasWords = true;
    return !hasWords;
  });
  return hasWords;
}

/** Gets the text ready for the link box. A caret inside a link selects all of that link. */
export function startLink(editor: Editor): LinkDraft | null {
  if (!canLink(editor.state)) return null;
  const { selection } = editor.state;
  if (!selection.empty) return { href: String(editor.getAttributes("link").href ?? ""), needsText: false };

  const link = linkAtCaret(editor.state);
  if (!link) return { href: "", needsText: true };
  editor.commands.setTextSelection(link);
  return { href: link.href, needsText: false };
}

/** Links the selected text, or adds new linked text at the caret. What is typed next is not part of the link. */
export function applyLink(editor: Editor, href: string, text: string) {
  editor
    .chain()
    .focus(null, { scrollIntoView: false })
    .command(({ tr, state }) => {
      const type = state.schema.marks.link;
      const mark = type.create({ href });
      const { from, to, empty, $from } = tr.selection;
      if (empty) tr.insert(from, state.schema.text(text, mark.addToSet(state.storedMarks ?? $from.marks())));
      else tr.addMark(from, to, mark);
      tr.setSelection(Selection.near(tr.doc.resolve(empty ? from + text.length : to), -1));
      tr.removeStoredMark(type).setMeta("preventAutolink", true);
      return true;
    })
    .run();
}

/** Keeps the words and takes the link off them. */
export function removeLink(editor: Editor) {
  editor.chain().focus(null, { scrollIntoView: false }).extendMarkRange("link").unsetLink().setTextSelection(editor.state.selection.to).run();
}

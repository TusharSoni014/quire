import { Extension, type Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import {
  absolutePositionToRelativePosition,
  relativePositionToAbsolutePosition,
  ySyncPluginKey,
} from "@tiptap/y-tiptap";
import * as Y from "yjs";

import type { CommentAnchor } from "@/lib/api";
import { MAX_QUOTE_LENGTH } from "@/lib/validation";

/** The part of a comment that says which text it is about. */
export type MarkedText = { id: string; quote: string; anchor: CommentAnchor | null };
/** Where that text is right now. */
export type CommentPlace = { id: string; from: number; to: number };

type MarksState = { comments: MarkedText[]; activeId: string | null; places: CommentPlace[] };
type SyncState = { doc: Y.Doc; type: Y.XmlFragment; binding: { mapping: never } | null };

const marksKey = new PluginKey<MarksState>("commentMarks");

/**
 * Colours the text that has comments. The colour is only drawn on top: a comment
 * never changes the document, so people who may not edit can still add one.
 */
export const CommentMarks = Extension.create<{ onSelect: (id: string) => void }>({
  name: "commentMarks",

  addOptions() {
    return { onSelect: () => {} };
  },

  addProseMirrorPlugins() {
    const { onSelect } = this.options;
    return [
      new Plugin<MarksState>({
        key: marksKey,
        state: {
          init: () => ({ comments: [], activeId: null, places: [] }),
          apply(tr, marks, _before, state) {
            const change = tr.getMeta(marksKey) as Pick<MarksState, "comments" | "activeId"> | undefined;
            if (change) return { ...change, places: findPlaces(change.comments, state) };
            if (!tr.docChanged) return marks;
            // Edits made here reach the shared text a moment later, so for now the
            // places move along. After anyone else's edit they are looked up again.
            if (tr.getMeta(ySyncPluginKey)) return { ...marks, places: findPlaces(marks.comments, state) };
            const places = marks.places
              .map(({ id, from, to }) => ({ id, from: tr.mapping.map(from, 1), to: tr.mapping.map(to, -1) }))
              .filter(({ from, to }) => from < to);
            return { ...marks, places };
          },
        },
        props: {
          decorations(state) {
            const marks = marksKey.getState(state);
            if (!marks?.places.length) return null;
            return DecorationSet.create(
              state.doc,
              marks.places.map(({ id, from, to }) =>
                Decoration.inline(from, to, { class: id === marks.activeId ? "comment-mark is-active" : "comment-mark" }),
              ),
            );
          },
          handleClick(view, position) {
            const at = marksKey
              .getState(view.state)!
              .places.filter(({ from, to }) => from <= position && position <= to)
              // The shortest one, when a comment is inside another.
              .sort((a, b) => a.to - a.from - (b.to - b.from))[0];
            if (at) onSelect(at.id);
            return false;
          },
        },
      }),
    ];
  },
});

export function showCommentMarks(editor: Editor, comments: MarkedText[], activeId: string | null) {
  const { state, view } = editor;
  view.dispatch(state.tr.setMeta(marksKey, { comments, activeId }).setMeta("addToHistory", false));
}

export const commentPlaces = (state: EditorState) => marksKey.getState(state)?.places ?? [];

/** The selected text, ready to be commented on. Null when no words are selected. */
export function selectedText(state: EditorState): { quote: string; anchor: CommentAnchor } | null {
  const range = textRange(state.doc, state.selection.from, state.selection.to);
  const sync = ySyncPluginKey.getState(state) as SyncState | undefined;
  if (!range || !sync?.binding) return null;
  const quote = state.doc.textBetween(range.from, range.to, " ", " ").trim().slice(0, MAX_QUOTE_LENGTH).trim();
  if (!quote) return null;

  const at = (position: number) =>
    Y.relativePositionToJSON(
      absolutePositionToRelativePosition(position, sync.type, sync.binding!.mapping),
    ) as Record<string, unknown>;
  // `at` names the letter on the left. The comment holds on to its own first and last
  // letters, so text written before or after them is not part of it.
  return { quote, anchor: { from: { ...at(range.from + 1), assoc: 0 }, to: { ...at(range.to), assoc: -1 } } };
}

function textRange(doc: Node, from: number, to: number) {
  let start: number | null = null;
  let end = 0;
  doc.nodesBetween(from, to, (node, at) => {
    if (!node.isText) return;
    start ??= Math.max(from, at);
    end = Math.min(to, at + node.nodeSize);
  });
  return start !== null && start < end ? { from: start as number, to: end } : null;
}

function findPlaces(comments: MarkedText[], state: EditorState): CommentPlace[] {
  const sync = ySyncPluginKey.getState(state) as SyncState | undefined;
  return comments.flatMap(({ id, quote, anchor }) => {
    const place = (anchor && sync && resolve(anchor, sync, state.doc)) ?? findQuote(quote, state.doc);
    return place ? [{ id, ...place }] : [];
  });
}

function resolve(anchor: CommentAnchor, { doc, type, binding }: SyncState, page: Node) {
  if (!binding) return null;
  try {
    const [from, to] = [anchor.from, anchor.to].map((position) =>
      relativePositionToAbsolutePosition(doc, type, Y.createRelativePositionFromJSON(position), binding.mapping),
    );
    return from !== null && to !== null && from < to && to <= page.content.size ? { from, to } : null;
  } catch {
    // An anchor this page can't read. The quote may still be found.
    return null;
  }
}

/** Bringing back an old version writes the text anew, and then only the words are left to go by. */
function findQuote(quote: string, page: Node) {
  let found: { from: number; to: number } | null = null;
  page.descendants((node, at) => {
    if (found) return false;
    if (!node.isTextblock) return true;
    const index = node.textBetween(0, node.content.size, undefined, "\ufffc").indexOf(quote);
    if (index >= 0) found = { from: at + 1 + index, to: at + 1 + index + quote.length };
    return false;
  });
  return found as { from: number; to: number } | null;
}

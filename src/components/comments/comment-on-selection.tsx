"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import { MessageSquarePlusIcon } from "lucide-react";
import { toast } from "sonner";

import { selectedText } from "@/lib/editor/comment-marks";
import { useCommentStore } from "@/stores/comment-store";

/** Starts a comment on the selected text, or says what to do when there is none. */
export function commentOnSelection(editor: Editor) {
  const selected = selectedText(editor.state);
  if (selected) useCommentStore.getState().start(selected);
  else toast.info("Select the text you want to comment on first.");
}

/** A round button at the edge of the page, beside the selected text. */
export function CommentOnSelection({ editor }: { editor: Editor }) {
  const top = useEditorState({
    editor,
    selector: ({ editor }) => {
      const { from, to, empty } = editor.state.selection;
      if (empty || editor.isDestroyed || !editor.state.doc.textBetween(from, to, " ").trim()) return null;
      const page = editor.view.dom.closest("[data-sheet]");
      if (!page) return null;
      return Math.round(editor.view.coordsAtPos(from).top - page.getBoundingClientRect().top);
    },
  });
  if (top === null) return null;

  return (
    <button
      type="button"
      aria-label="Comment on the selected text"
      title="Comment on the selected text"
      style={{ top }}
      className="absolute right-1 z-20 grid size-9 animate-in place-items-center rounded-full border bg-background text-primary duration-150 outline-none fade-in-0 zoom-in-90 hover:border-primary hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 sm:right-5"
      // Pressing a button would otherwise take the selection away first.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => commentOnSelection(editor)}
    >
      <MessageSquarePlusIcon className="size-4" />
    </button>
  );
}

import type { Editor } from "@tiptap/core";
import { relativePositionToAbsolutePosition, ySyncPluginKey } from "@tiptap/y-tiptap";
import type { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";

/** Someone's caret in the text, with their name on a small flag. */
export function drawCaret(user: { name?: string; color?: string }) {
  const caret = document.createElement("span");
  caret.className = "live-caret";
  caret.style.setProperty("--person", user.color ?? "transparent");
  const flag = document.createElement("span");
  flag.className = "live-caret-name";
  flag.textContent = user.name ?? "";
  caret.append(flag);
  return caret;
}

/** Where someone's caret is, or null when they have not put it in the text. */
export function placeOfCaret(editor: Editor, awareness: Awareness, client: number): number | null {
  const cursor = awareness.getStates().get(client)?.cursor as { head?: unknown } | null | undefined;
  const sync = ySyncPluginKey.getState(editor.state);
  if (!cursor?.head || !sync?.binding) return null;
  return relativePositionToAbsolutePosition(
    sync.doc,
    sync.type,
    Y.createRelativePositionFromJSON(cursor.head),
    sync.binding.mapping,
  );
}

import type { JSONContent } from "@tiptap/core";
import { del, delMany, entries, get, set } from "idb-keyval";
import type * as Y from "yjs";

import { contentOf, openStates, type DocumentState } from "@/lib/editor/merge";
import { isSameContent } from "@/lib/editor/same-content";

/** Unsaved work kept in this browser, so a closed tab or a crash loses nothing. */
export type Draft = DocumentState & {
  /** The same text once more, for when its history no longer fits the document's. */
  content: JSONContent;
  editedAt: number;
};

// Keyed by person as well, so a shared computer never shows someone else's draft.
const keyFor = (userId: string, documentId: string) => `quire:draft:${userId}:${documentId}`;
// Pictures are stored one by one, so typing doesn't write them again every time.
const imagePrefix = (userId: string, documentId: string) => `quire:image:${userId}:${documentId}:`;

export type DraftImage = { id: string; blob: Blob };

export async function loadDraft(userId: string, documentId: string): Promise<Draft | null> {
  try {
    return (await get<Draft>(keyFor(userId, documentId))) ?? null;
  } catch {
    return null;
  }
}

/** Resolves to false when the browser refuses to store it, for example in private mode. */
export async function storeDraft(userId: string, documentId: string, draft: Draft) {
  try {
    await set(keyFor(userId, documentId), draft);
    return true;
  } catch {
    return false;
  }
}

/** Pictures of this document that were not uploaded yet. */
export async function loadDraftImages(userId: string, documentId: string): Promise<DraftImage[]> {
  const prefix = imagePrefix(userId, documentId);
  try {
    return (await entries<string, Blob>())
      .filter(([key, blob]) => String(key).startsWith(prefix) && blob instanceof Blob)
      .map(([key, blob]) => ({ id: key.slice(prefix.length), blob }));
  } catch {
    return [];
  }
}

/** Resolves to false when the browser refuses to store it, for example when it is full. */
export async function storeDraftImage(userId: string, documentId: string, { id, blob }: DraftImage) {
  try {
    await set(imagePrefix(userId, documentId) + id, blob);
    return true;
  } catch {
    return false;
  }
}

export async function clearDraft(userId: string, documentId: string) {
  try {
    const images = await loadDraftImages(userId, documentId);
    await delMany(images.map(({ id }) => imagePrefix(userId, documentId) + id));
    await del(keyFor(userId, documentId));
  } catch {
    // Nothing to do: an old draft is compared with the server before it is used.
  }
}

/** `text` is what the editor opens with. */
export type Opening = { text: Y.Doc } & (
  | /** No local work: show what the server has. */ { kind: "clean" }
  /** Local work fits on top of what the server has, whoever saved in between: carry on with it. */
  | { kind: "restored"; draft: Draft }
  /** The two can't be merged, or the document can no longer be edited: ask before using it. */
  | { kind: "outdated"; draft: Draft }
);

export function decideOpening(document: DocumentState & { canEdit: boolean }, draft: Draft | null): Opening {
  const text = openStates(document.state);
  if (!draft) return { kind: "clean", text };
  const saved = contentOf(text);
  if (isSameContent(draft.content, saved)) return { kind: "clean", text };

  if (document.canEdit && draft.origin === document.origin) {
    try {
      const merged = openStates(document.state, draft.state);
      return isSameContent(contentOf(merged), saved)
        ? { kind: "clean", text }
        : { kind: "restored", draft, text: merged };
    } catch {
      // A damaged draft. Its plain text can still be kept as a copy.
    }
  }
  return { kind: "outdated", draft, text };
}

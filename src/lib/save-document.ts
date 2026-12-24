import "server-only";

import type { JSONContent } from "@tiptap/core";
import * as Y from "yjs";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { stateOf } from "@/lib/documents";
import { contentOf, openStates, type DocumentState } from "@/lib/editor/merge";
import { isSameContent } from "@/lib/editor/same-content";
import { parseContent } from "@/lib/editor/schema";
import { ApiError } from "@/lib/http";

const MAX_TRIES = 5;

type SavedText = {
  version: number;
  /** What the server had that the sender did not: text other people saved. */
  missing: Uint8Array;
  /** The version just written and the one before it, for the history. Null when nothing was new. */
  history: Prisma.DocumentVersionCreateManyInput[] | null;
};

/**
 * Merges someone's text into the saved one. Both sets of edits are kept, so two
 * people saving at the same moment never overwrite each other. It is refused
 * only when the two do not share a history, which merging could not handle.
 */
export async function saveText(documentId: string, userId: string, sent: DocumentState): Promise<SavedText> {
  for (let attempt = 0; attempt < MAX_TRIES; attempt += 1) {
    const current = await db.document.findUnique({
      where: { id: documentId },
      select: {
        content: true,
        version: true,
        state: true,
        stateVersion: true,
        stateOrigin: true,
        updatedAt: true,
        lastEditedById: true,
        lastEditedBy: { select: { name: true, email: true } },
      },
    });
    if (!current) throw new ApiError(404, "NOT_FOUND", "This document was deleted.");

    const stored = stateOf(current);
    if (stored.origin !== sent.origin) {
      throw new ApiError(409, "CONFLICT", "Someone saved a newer version of this document.", {
        version: current.version,
        editedBy: current.lastEditedBy?.name ?? current.lastEditedBy?.email ?? null,
        editedAt: current.updatedAt.toISOString(),
      });
    }

    const { merged, content, missing } = merge(stored.state, sent.state);
    if (isSameContent(content, current.content)) {
      // Already there: an earlier save arrived and its answer got lost, or a change was undone.
      return { version: current.version, missing, history: null };
    }

    // Matching on the version makes this a compare-and-swap. If someone saved in
    // between, nothing is written, and the merge runs again on top of theirs.
    const version = current.version + 1;
    const written = await db.document.updateMany({
      where: { id: documentId, version: current.version },
      data: {
        content,
        version,
        state: merged,
        stateVersion: version,
        stateOrigin: stored.origin,
        lastEditedById: userId,
      },
    });
    if (written.count === 1) {
      return {
        version,
        missing,
        history: [
          {
            documentId,
            version: current.version,
            content: current.content as Prisma.InputJsonValue,
            savedById: current.lastEditedById,
            createdAt: current.updatedAt,
          },
          { documentId, version, content, savedById: userId },
        ],
      };
    }
  }
  throw new ApiError(503, "BUSY", "Many people are saving at once. Try again in a moment.");
}

function merge(stored: Uint8Array, sent: Uint8Array) {
  const invalid = () => new ApiError(400, "INVALID_CONTENT", "That content can't be saved.");
  let document: Y.Doc;
  let content: JSONContent | null;
  let missing: Uint8Array;
  try {
    document = openStates(stored, sent);
    content = parseContent(contentOf(document));
    missing = Y.encodeStateAsUpdate(document, Y.encodeStateVectorFromUpdate(sent));
  } catch {
    throw invalid();
  }
  if (!content) throw invalid();
  return { merged: new Uint8Array(Y.encodeStateAsUpdate(document)), content, missing };
}

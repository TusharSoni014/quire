import { getSchema, type JSONContent } from "@tiptap/core";
import { prosemirrorToYXmlFragment, yDocToProsemirrorJSON } from "@tiptap/y-tiptap";
import * as Y from "yjs";

import { documentExtensions } from "@/lib/editor/schema";

/**
 * A document's text as a Yjs document. Two people can change it at the same time,
 * apart from each other, and both sets of changes fit together afterwards.
 *
 * `origin` is the version a Yjs document was first built from. States with the
 * same origin share a history and can be merged. Others would end up with every
 * line twice, so they never are.
 */
export type DocumentState = { origin: number; state: Uint8Array };

/** Marks changes that came from the server, so they don't count as unsaved edits. */
export const FROM_SERVER = "server";

/** Where the text lives inside the Yjs document. */
export const TEXT_FIELD = "body";

const schema = getSchema(documentExtensions);

/**
 * Builds the state for text that has none yet. The writer's id is fixed, so
 * building it twice from the same text gives the same bytes, and two people who
 * open the document at the same moment still share one history.
 */
export function stateFromContent(content: JSONContent): Uint8Array {
  const document = new Y.Doc();
  document.clientID = 1;
  prosemirrorToYXmlFragment(schema.nodeFromJSON(content), document.getXmlFragment(TEXT_FIELD));
  return Y.encodeStateAsUpdate(document);
}

/** A Yjs document holding everything in the given states. Throws when one is damaged. */
export function openStates(...states: Uint8Array[]) {
  const document = new Y.Doc();
  for (const state of states) Y.applyUpdate(document, state);
  return document;
}

/** The text as the editor would write it. Throws when it is not something the editor could show. */
export function contentOf(document: Y.Doc): JSONContent {
  return schema.nodeFromJSON(yDocToProsemirrorJSON(document, TEXT_FIELD)).toJSON();
}

/** A mark of exactly what a document held at one moment, small enough to send along. */
export const momentOf = (document: Y.Doc) => Y.encodeSnapshot(Y.snapshot(document));

/** True when the document holds just what it held then, and nothing has changed since. */
export function isAtMoment(document: Y.Doc, moment: Uint8Array) {
  return Y.equalSnapshots(Y.snapshot(document), Y.decodeSnapshot(moment));
}

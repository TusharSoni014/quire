import "server-only";

import type { JSONContent } from "@tiptap/core";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { stateFromContent, type DocumentState } from "@/lib/editor/merge";
import { previewOf, type PreviewLine } from "@/lib/editor/preview";
import { ApiError } from "@/lib/http";
import { imageKey } from "@/lib/image-rules";
import { can, resolveRole, roleOfShare, type DocumentAction } from "@/lib/permissions";
import { copyFile, isStorageEnabled } from "@/lib/storage";

const ACTION_DENIED: Record<DocumentAction, string> = {
  read: "You can't open this document.",
  comment: "You can view this document but not comment on it.",
  edit: "You can't edit this document.",
  rename: "You can't rename this document.",
  history: "Only people who can edit see older versions.",
  share: "Only the owner and people who manage this document can change who has access.",
  moderate: "You can only delete your own comments.",
  delete: "Only the owner can delete this document.",
};

const notFound = () =>
  new ApiError(404, "NOT_FOUND", "This document doesn't exist, or you no longer have access.");

/**
 * Checks access and returns the role. A document the person cannot see answers
 * 404, the same as one that does not exist, so ids cannot be probed.
 */
export async function requireAccess(documentId: string, userId: string, action: DocumentAction) {
  const document = await db.document.findUnique({
    where: { id: documentId },
    select: {
      id: true,
      ownerId: true,
      sourceKey: true,
      sourceName: true,
      sourceType: true,
      shares: { where: { userId }, select: { userId: true, role: true } },
    },
  });
  const role = document && resolveRole(document, userId);
  if (!document || !role) {
    throw notFound();
  }
  if (!can(role, action)) {
    throw new ApiError(403, "NOT_ALLOWED", ACTION_DENIED[action]);
  }
  return { document, role };
}

export const person = { select: { id: true, name: true, email: true, image: true } } as const;

/** Reads only the top of each document, so a long one costs no more than a short one. */
async function readPreviews(userId: string) {
  const rows = await db.$queryRaw<{ id: string; blocks: Prisma.JsonArray }[]>`
    SELECT "id", jsonb_path_query_array("content", '$.content[0 to 8]') AS "blocks"
    FROM "Document"
    WHERE "ownerId" = ${userId}
      OR "id" IN (SELECT "documentId" FROM "DocumentShare" WHERE "userId" = ${userId})`;
  return new Map<string, PreviewLine[]>(rows.map(({ id, blocks }) => [id, previewOf(blocks as JSONContent[])]));
}

export async function listDocuments(userId: string) {
  const select = {
    id: true,
    title: true,
    updatedAt: true,
    sourceName: true,
    owner: person,
    lastEditedBy: person,
    _count: { select: { shares: true } },
  } as const;

  const [previews, owned, shared] = await Promise.all([
    readPreviews(userId),
    db.document.findMany({ where: { ownerId: userId }, orderBy: { updatedAt: "desc" }, select }),
    db.document.findMany({
      where: { shares: { some: { userId } } },
      orderBy: { updatedAt: "desc" },
      select: { ...select, shares: { where: { userId }, select: { role: true } } },
    }),
  ]);

  return {
    owned: owned.map(({ _count, ...document }) => ({
      ...document,
      preview: previews.get(document.id) ?? [],
      role: "owner" as const,
      sharedWith: _count.shares,
    })),
    shared: shared.map(({ _count, shares, ...document }) => ({
      ...document,
      preview: previews.get(document.id) ?? [],
      role: roleOfShare(shares[0]?.role ?? "VIEWER"),
      sharedWith: _count.shares,
    })),
  };
}

const details = {
  id: true,
  title: true,
  version: true,
  updatedAt: true,
  sourceKey: true,
  sourceName: true,
  ownerId: true,
  owner: person,
  lastEditedBy: person,
} as const;

/**
 * A document for someone who may read it. The text is the only large part, so it
 * can be left out when the question is just whether anything has changed.
 */
export async function getDocument(documentId: string, userId: string, { withContent }: { withContent: boolean }) {
  const document = await db.document.findUnique({
    where: { id: documentId },
    select: {
      ...details,
      content: withContent,
      state: withContent,
      stateVersion: true,
      stateOrigin: true,
      shares: { where: { userId }, select: { userId: true, role: true } },
    },
  });
  const role = document && resolveRole(document, userId);
  if (!document || !role) throw notFound();

  const { id, title, version, updatedAt, sourceName, owner, lastEditedBy } = document;
  return {
    details: {
      id,
      title,
      version,
      updatedAt,
      sourceName,
      owner,
      lastEditedBy,
      role,
      hasSourceFile: Boolean(document.sourceKey),
      canAddImages: isStorageEnabled,
    },
    text: withContent ? stateOf(document) : null,
  };
}

/**
 * The text as a Yjs document. The stored one counts only when it belongs to the
 * current version. New and imported documents don't have one yet.
 */
export function stateOf(document: {
  content: Prisma.JsonValue;
  version: number;
  state: Uint8Array | null;
  stateVersion: number | null;
  stateOrigin: number | null;
}): DocumentState {
  const { content, version, state, stateVersion, stateOrigin } = document;
  if (state && stateOrigin !== null && stateVersion === version) return { origin: stateOrigin, state };
  return { origin: version, state: stateFromContent(content as JSONContent) };
}

/**
 * Gives a new document its own copy of the pictures in its text, and returns the
 * ids it could not get: ones never uploaded, or from a document this person can
 * no longer open.
 */
export async function copyImages(
  imageIds: string[],
  fromDocumentId: string | undefined,
  toDocumentId: string,
  userId: string,
) {
  if (!fromDocumentId || !isStorageEnabled) return imageIds;
  try {
    await requireAccess(fromDocumentId, userId, "read");
  } catch (error) {
    if (error instanceof ApiError) return imageIds;
    throw error;
  }
  const copied = await Promise.all(
    imageIds.map((id) => copyFile(imageKey(fromDocumentId, id), imageKey(toDocumentId, id))),
  );
  return imageIds.filter((_, index) => !copied[index]);
}

export async function listShares(documentId: string) {
  return db.documentShare.findMany({
    where: { documentId },
    orderBy: { createdAt: "asc" },
    select: { role: true, user: person },
  });
}

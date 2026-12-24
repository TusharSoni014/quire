import type { JSONContent } from "@tiptap/core";

import type { PreviewLine } from "@/lib/editor/preview";
import { imageUrl } from "@/lib/image-rules";
import type { DocumentRole, ShareRole } from "@/lib/permissions";

export type Person = { id: string; name: string | null; email: string; image: string | null };
export type Share = { role: ShareRole; user: Person };

export type DocumentSummary = {
  id: string;
  title: string;
  updatedAt: string;
  sourceName: string | null;
  owner: Person;
  lastEditedBy: Person | null;
  role: DocumentRole;
  sharedWith: number;
  /** The first lines of the text. */
  preview: PreviewLine[];
};

export type DocumentList = { owned: DocumentSummary[]; shared: DocumentSummary[] };

export type DocumentDetail = {
  id: string;
  title: string;
  /** The text as a Yjs document in base64, and the version its history began with. */
  state: string;
  origin: number;
  version: number;
  updatedAt: string;
  sourceName: string | null;
  hasSourceFile: boolean;
  /** False when the server has nowhere to store images. */
  canAddImages: boolean;
  owner: Person;
  lastEditedBy: Person | null;
  role: DocumentRole;
};

export type SavedVersion = { version: number; createdAt: string; savedBy: Person | null };

/** Two Yjs positions around some text. They stay with it while the rest changes. */
export type CommentAnchor = { from: Record<string, unknown>; to: Record<string, unknown> };
export type CommentReply = { id: string; body: string; createdAt: string; author: Person };
export type CommentThread = CommentReply & {
  quote: string;
  anchor: CommentAnchor | null;
  resolvedAt: string | null;
  resolvedBy: Person | null;
  replies: CommentReply[];
};
export type NewComment =
  | { body: string; parentId: string }
  | { body: string; quote: string; anchor: CommentAnchor };

/** Where to meet the other people in a document. */
export type LiveRoom = { url: string; room: string; origin: number; ticket: string };

/** A failed request. `status` is 0 when the server could not be reached. */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

async function request<Result>(path: string, init?: RequestInit): Promise<Result> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiRequestError(0, "OFFLINE", "Can't reach Quire. Check your connection.");
  }
  if (response.status === 204) return undefined as Result;

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiRequestError(
      response.status,
      body?.error?.code ?? "UNKNOWN",
      body?.error?.message ?? "Something went wrong. Try again.",
      body?.error?.details,
    );
  }
  return body as Result;
}

function send<Result>(method: string, path: string, body?: unknown) {
  return request<Result>(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** Fetch can't report how much has been sent, so this one uses the older request type. */
function upload(path: string, body: Blob, onProgress?: (percent: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const sending = new XMLHttpRequest();
    sending.open("PUT", path);
    sending.setRequestHeader("Content-Type", body.type);
    sending.responseType = "json";
    sending.upload.onprogress = ({ loaded, total }) => {
      if (total > 0) onProgress?.(Math.round((loaded / total) * 100));
    };
    sending.onload = () => {
      if (sending.status < 300) return resolve();
      const error = sending.response?.error;
      reject(
        new ApiRequestError(
          sending.status,
          error?.code ?? "UNKNOWN",
          error?.message ?? "That image couldn't be uploaded. Try again.",
        ),
      );
    };
    sending.onerror = () =>
      reject(new ApiRequestError(0, "OFFLINE", "Can't reach Quire. Check your connection."));
    sending.send(body);
  });
}

export const api = {
  register: (input: { name: string; email: string; password: string }) =>
    send<{ email: string }>("POST", "/api/account/register", input),
  verifyEmail: (token: string) => send<{ email: string }>("POST", "/api/account/verify", { token }),
  resendVerification: (email: string) =>
    send<{ email: string }>("POST", "/api/account/resend", { email }),
  updateSettings: (input: { autosaveMinutes: number }) =>
    send<{ autosaveMinutes: number }>("PATCH", "/api/account/settings", input),

  listDocuments: () => request<DocumentList>("/api/documents"),
  getDocument: (id: string) => request<DocumentDetail>(`/api/documents/${id}`),
  /** `missingImages` lists the pictures in the content that the new document does not have. */
  createDocument: (input: { title?: string; content?: JSONContent; copyImagesFrom?: string } = {}) =>
    send<{ id: string; missingImages: string[] }>("POST", "/api/documents", input),
  importDocument: (file: File) => {
    const body = new FormData();
    body.set("file", file);
    return request<{ id: string; skippedImages: number }>("/api/documents/import", {
      method: "POST",
      body,
    });
  },
  renameDocument: (id: string, title: string) =>
    send<{ title: string }>("PATCH", `/api/documents/${id}`, { title }),
  /** `missing` is what others saved in the meantime. Both arrive in one document. */
  saveText: (id: string, text: { state: string; origin: number }) =>
    send<{ version: number; missing: string }>("PATCH", `/api/documents/${id}`, text),
  /** Null when this Quire has no live server. */
  getLiveRoom: (id: string) => request<LiveRoom | null>(`/api/documents/${id}/live`),
  uploadImage: (id: string, imageId: string, image: Blob, onProgress?: (percent: number) => void) =>
    upload(imageUrl(id, imageId), image, onProgress),
  deleteDocument: (id: string) => send<void>("DELETE", `/api/documents/${id}`),

  listVersions: (id: string) => request<SavedVersion[]>(`/api/documents/${id}/versions`),
  getVersion: (id: string, version: number) =>
    request<{ content: JSONContent }>(`/api/documents/${id}/versions/${version}`),

  listComments: (id: string) => request<CommentThread[]>(`/api/documents/${id}/comments`),
  addComment: (id: string, comment: NewComment) =>
    send<{ id: string }>("POST", `/api/documents/${id}/comments`, comment),
  resolveComment: (id: string, commentId: string, resolved: boolean) =>
    send<void>("PATCH", `/api/documents/${id}/comments/${commentId}`, { resolved }),
  deleteComment: (id: string, commentId: string) =>
    send<void>("DELETE", `/api/documents/${id}/comments/${commentId}`),

  listShares: (id: string) => request<Share[]>(`/api/documents/${id}/shares`),
  addShare: (id: string, input: { email: string; role: ShareRole }) =>
    send<Share[]>("POST", `/api/documents/${id}/shares`, input),
  updateShare: (id: string, userId: string, role: ShareRole) =>
    send<Share[]>("PATCH", `/api/documents/${id}/shares/${userId}`, { role }),
  removeShare: (id: string, userId: string) =>
    send<void>("DELETE", `/api/documents/${id}/shares/${userId}`),
};

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}

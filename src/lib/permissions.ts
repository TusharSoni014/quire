export type ShareRole = "VIEWER" | "COMMENTER" | "EDITOR" | "MANAGER";
export type DocumentRole = "owner" | "manager" | "editor" | "commenter" | "viewer";
export type DocumentAction =
  | "read"
  | "comment"
  | "edit"
  | "rename"
  /** See and bring back older versions. */
  | "history"
  | "share"
  /** Delete comments that other people wrote. */
  | "moderate"
  | "delete";

const viewer = ["read"] as const;
const commenter = [...viewer, "comment"] as const;
const editor = [...commenter, "edit", "rename", "history"] as const;
const manager = [...editor, "share", "moderate"] as const;
const owner = [...manager, "delete"] as const;

const ALLOWED: Record<DocumentRole, readonly DocumentAction[]> = { owner, manager, editor, commenter, viewer };

const SHARED_AS: Record<ShareRole, DocumentRole> = {
  VIEWER: "viewer",
  COMMENTER: "commenter",
  EDITOR: "editor",
  MANAGER: "manager",
};

/** What can be given to someone, from least to most. */
export const SHARE_ROLES: { role: ShareRole; name: string; detail: string }[] = [
  { role: "VIEWER", name: "Can view", detail: "Read and export" },
  { role: "COMMENTER", name: "Can comment", detail: "Read and leave comments" },
  { role: "EDITOR", name: "Can edit", detail: "Write, rename and see older versions" },
  { role: "MANAGER", name: "Can manage", detail: "Edit, and change who has access" },
];

export const ROLE_NAMES: Record<DocumentRole, string> = {
  owner: "You own this",
  manager: "You can manage",
  editor: "You can edit",
  commenter: "You can comment",
  viewer: "You can view",
};

export const roleOfShare = (role: ShareRole) => SHARED_AS[role] ?? "viewer";

/** What this person is to the document, or null when they have no access. */
export function resolveRole(
  document: { ownerId: string; shares: { userId: string; role: ShareRole }[] },
  userId: string,
): DocumentRole | null {
  if (document.ownerId === userId) return "owner";
  const share = document.shares.find((entry) => entry.userId === userId);
  return share ? roleOfShare(share.role) : null;
}

export function can(role: DocumentRole | null, action: DocumentAction) {
  return role !== null && ALLOWED[role].includes(action);
}

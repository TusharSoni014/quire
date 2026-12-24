import { z } from "zod";

export const AUTOSAVE_STOPS = [1, 3, 5, 10, 15, 20, 30] as const;
export const DEFAULT_AUTOSAVE_MINUTES = 5;
export const MAX_TITLE_LENGTH = 120;
export const MAX_COMMENT_LENGTH = 2000;
export const MAX_QUOTE_LENGTH = 300;

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));

export const credentialsSchema = z.object({ email, password: z.string().min(1).max(72) });

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80, "Use a shorter name."),
  email,
  password: z
    .string()
    .min(8, "Use at least 8 characters for your password.")
    .max(72, "Use 72 characters or fewer for your password."),
});

export const emailOnlySchema = z.object({ email });

export const verifySchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, "This link is not valid."),
});

export const titleSchema = z
  .string()
  .trim()
  .max(MAX_TITLE_LENGTH, `Keep the title under ${MAX_TITLE_LENGTH} characters.`)
  .transform((title) => title || "Untitled document");

export const updateDocumentSchema = z.union([
  /** The whole text as a Yjs document, in base64. */
  z.object({ state: z.string().max(4_000_000, "This document is too long to save."), origin: z.number().int().positive() }),
  z.object({ title: titleSchema }),
]);

export const createDocumentSchema = z.object({
  title: titleSchema.optional(),
  content: z.unknown().optional(),
  /** The document this content comes from, so its pictures can be copied too. */
  copyImagesFrom: z.string().max(64).optional(),
});

export const shareRoleSchema = z.enum(["VIEWER", "COMMENTER", "EDITOR", "MANAGER"]);
export const createShareSchema = z.object({ email, role: shareRoleSchema });
export const updateShareSchema = z.object({ role: shareRoleSchema });

const commentBody = z
  .string()
  .trim()
  .min(1, "Write something first.")
  .max(MAX_COMMENT_LENGTH, `Keep a comment under ${MAX_COMMENT_LENGTH} characters.`);
/** A place in the text, as Yjs writes it. The browser reads it back and ignores what it can't place. */
const place = z.record(z.string(), z.unknown());

export const createCommentSchema = z.union([
  z.object({ body: commentBody, parentId: z.string().max(64) }),
  z.object({
    body: commentBody,
    quote: z.string().trim().min(1).max(MAX_QUOTE_LENGTH),
    anchor: z
      .object({ from: place, to: place })
      .refine((anchor) => JSON.stringify(anchor).length < 2_000, "That place in the text can't be used."),
  }),
]);
export const updateCommentSchema = z.object({ resolved: z.boolean() });

export const settingsSchema = z.object({
  autosaveMinutes: z
    .number()
    .int()
    .min(1, "Autosave can run at most once a minute.")
    .max(30, "Autosave can wait at most 30 minutes."),
});

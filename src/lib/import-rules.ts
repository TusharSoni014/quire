/** Import limits shared by the file picker and the API. */
export const IMPORT_EXTENSIONS = ["docx", "md", "txt"] as const;
export type ImportExtension = (typeof IMPORT_EXTENSIONS)[number];

export const IMPORT_ACCEPT = IMPORT_EXTENSIONS.map((extension) => `.${extension}`).join(",");

/** Vercel rejects request bodies over 4.5 MB, so the limit stays under that. */
export const MAX_IMPORT_BYTES = 4 * 1024 * 1024;

export const IMPORT_MIME_TYPES: Record<ImportExtension, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  md: "text/markdown; charset=utf-8",
  txt: "text/plain; charset=utf-8",
};

export function fileExtension(name: string): ImportExtension | null {
  const extension = name.split(".").pop()?.toLowerCase();
  return IMPORT_EXTENSIONS.find((allowed) => allowed === extension) ?? null;
}

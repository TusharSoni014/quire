/** Image limits and addresses, shared by the editor and the API. */
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

export const IMAGE_ACCEPT = IMAGE_TYPES.join(",");

/** Vercel rejects request bodies over 4.5 MB, so the limit stays under that. */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

/** The browser picks the id, so sending the same image twice is harmless. */
export const IMAGE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export const imageFolder = (documentId: string) => `images/${documentId}`;
export const imageKey = (documentId: string, imageId: string) => `${imageFolder(documentId)}/${imageId}`;

export const imageUrl = (documentId: string, imageId: string) =>
  `/api/documents/${encodeURIComponent(documentId)}/images/${imageId}`;

/** Reads an address made by imageUrl, with or without a host in front. */
export function parseImageUrl(source: string) {
  const match = source.match(/\/api\/documents\/([^/?#]+)\/images\/([0-9a-f-]{36})$/);
  if (!match || !IMAGE_ID.test(match[2])) return null;
  return { documentId: decodeURIComponent(match[1]), imageId: match[2] };
}

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  signature.every((byte, index) => bytes[offset + index] === byte);

/** Goes by the first bytes, because a file's name and stated type can be wrong. */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return "image/webp";
  }
  return null;
}

import { detectImageType, MAX_IMAGE_BYTES } from "@/lib/image-rules";

/** A problem with the picture itself, worded for the person who added it. */
export class ImageError extends Error {}

export type PreparedImage = { blob: Blob; width: number; height: number };

/** The page is 656 px wide, so this is still sharp on a high-density screen. */
const LONGEST_SIDES = [2400, 1800, 1200];
const QUALITY = 0.85;

/** Checks a picture, and makes it smaller or converts it when Quire can't store it as it is. */
export async function prepareImage(file: Blob): Promise<PreparedImage> {
  if (file.size === 0) throw new ImageError("That image is empty.");

  const type = detectImageType(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new ImageError("That image couldn't be read. Use a PNG, JPG, WebP or GIF.");
  });
  try {
    const { width, height } = bitmap;
    if (type && file.size <= MAX_IMAGE_BYTES) return { blob: new Blob([file], { type }), width, height };
    // Drawing it again would keep only the first frame.
    if (type === "image/gif") throw new ImageError("That GIF is over 4 MB. Choose a smaller one.");

    for (const longest of LONGEST_SIDES) {
      const smaller = await redraw(bitmap, longest);
      if (smaller && smaller.blob.size <= MAX_IMAGE_BYTES) return smaller;
    }
    throw new ImageError("That image is too large, even after making it smaller.");
  } finally {
    bitmap.close();
  }
}

async function redraw(bitmap: ImageBitmap, longest: number): Promise<PreparedImage | null> {
  const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

  let blob = await encode(canvas, "image/webp");
  if (blob?.type !== "image/webp") {
    // Safari can't write WebP. JPG has no transparency, so the page shows through as white.
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    blob = await encode(canvas, "image/jpeg");
  }
  return blob && { blob, width: canvas.width, height: canvas.height };
}

const encode = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));

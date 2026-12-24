import { IMAGE_ID, parseImageUrl } from "@/lib/image-rules";

/** A picture inside pasted text whose file still has to be collected. */
export type PastedImage = { id: string; source: string };

/**
 * Goes through the pictures in pasted HTML. Ones from Quire and ones embedded in
 * the HTML are kept. Ones that are only a link to another website are removed:
 * Quire can't read them, and showing them would tell that site who opens the document.
 */
export function sortPastedImages(html: string, documentId: string) {
  const collect: PastedImage[] = [];
  let removed = 0;
  if (!/<img\b/i.test(html)) return { html, collect, removed };

  const page = new DOMParser().parseFromString(html, "text/html");
  for (const image of page.querySelectorAll("img")) {
    const source = image.getAttribute("src") ?? "";
    const id = image.getAttribute("data-image-id") ?? "";
    const quire = IMAGE_ID.test(id) ? parseImageUrl(source) : null;

    if (quire) {
      // The same id can be used again, because ids belong to a document.
      if (quire.documentId !== documentId) {
        collect.push({ id, source: new URL(source, window.location.origin).pathname });
      }
    } else if (/^data:image\//i.test(source)) {
      const newId = crypto.randomUUID();
      image.setAttribute("data-image-id", newId);
      image.removeAttribute("src");
      collect.push({ id: newId, source });
    } else {
      image.remove();
      removed += 1;
    }
  }
  return { html: page.body.innerHTML, collect, removed };
}

/** Copying one picture gives HTML with nothing but that picture in it. */
export function hasPastedText(html: string) {
  return Boolean(new DOMParser().parseFromString(html, "text/html").body.textContent?.trim());
}

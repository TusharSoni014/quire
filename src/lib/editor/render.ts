import { getSchema, type JSONContent } from "@tiptap/core";
import { DOMSerializer } from "@tiptap/pm/model";

import { ImageNode, textExtensions } from "@/lib/editor/schema";

/**
 * A document as plain page elements, for places that only show it: an older
 * version, or the page that is printed. It goes through the editor's own schema,
 * so nothing gets in that the editor would not show. `findImage` gives another
 * address for a picture, for ones that are not on the server yet.
 */
export function renderContent(
  content: JSONContent,
  documentId: string,
  findImage: (imageId: string) => string | null = () => null,
): DocumentFragment {
  const schema = getSchema([...textExtensions, ImageNode.configure({ documentId })]);
  const page = DOMSerializer.fromSchema(schema).serializeFragment(
    schema.nodeFromJSON(content).content,
  ) as DocumentFragment;
  for (const image of page.querySelectorAll<HTMLImageElement>("img[data-image-id]")) {
    const source = findImage(image.dataset.imageId ?? "");
    if (source) image.src = source;
  }
  return page;
}

import { getSchema, mergeAttributes, Node, type JSONContent } from "@tiptap/core";
import StarterKit, { type StarterKitOptions } from "@tiptap/starter-kit";

import { IMAGE_ID, imageUrl } from "@/lib/image-rules";

const MAX_ALT_LENGTH = 300;

const size = (name: "width" | "height") => ({
  default: null,
  validate: "number|null",
  parseHTML: (element: HTMLElement) => Number.parseInt(element.getAttribute(name) ?? "", 10) || null,
});

/**
 * A picture in the text. It holds an id and never a web address, so a document
 * can only show files that were uploaded to it. The file itself is served by
 * /api/documents/:id/images/:imageId, which checks who is asking.
 */
export const ImageNode = Node.create<{ documentId: string | null }>({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,

  addOptions() {
    return { documentId: null };
  },

  addAttributes() {
    return {
      imageId: {
        default: null,
        validate: (value: unknown) => {
          if (typeof value !== "string" || !IMAGE_ID.test(value)) throw new RangeError("Invalid image id");
        },
        parseHTML: (element: HTMLElement) => element.getAttribute("data-image-id"),
        renderHTML: ({ imageId }: { imageId: string }) => ({ "data-image-id": imageId }),
      },
      alt: {
        default: "",
        validate: (value: unknown) => {
          if (typeof value !== "string" || value.length > MAX_ALT_LENGTH) throw new RangeError("Invalid description");
        },
        parseHTML: (element: HTMLElement) => (element.getAttribute("alt") ?? "").slice(0, MAX_ALT_LENGTH),
      },
      width: size("width"),
      height: size("height"),
    };
  },

  parseHTML() {
    return [
      {
        tag: "img[data-image-id]",
        getAttrs: (element) => (IMAGE_ID.test(element.getAttribute("data-image-id") ?? "") ? null : false),
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const { documentId } = this.options;
    const source = documentId ? { src: imageUrl(documentId, node.attrs.imageId) } : {};
    return ["img", mergeAttributes(HTMLAttributes, source)];
  },
});

/** Everything a document can hold except pictures, which the live editor extends. */
const formatting = {
  heading: { levels: [1, 2, 3] },
  link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
  // It adds an empty last line by itself, so just opening a document that ends
  // in a list would count as an unsaved edit.
  trailingNode: false,
  dropcursor: { color: "var(--thread)", width: 2 },
} satisfies Partial<StarterKitOptions>;

export const textExtensions = [StarterKit.configure(formatting)];

/** For the live editor, where undo takes back your own edits and nobody else's. */
export const sharedTextExtensions = [StarterKit.configure({ ...formatting, undoRedo: false })];

/**
 * The formatting a Quire document can hold. The browser editor, the file
 * importer and the API's validation all use this one list.
 */
export const documentExtensions = [...textExtensions, ImageNode];

export const EMPTY_DOCUMENT: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

const schema = getSchema(documentExtensions);

/** Returns clean content, or null when it is not a document the editor could open. */
export function parseContent(input: unknown): JSONContent | null {
  try {
    const node = schema.nodeFromJSON(input);
    if (node.type !== schema.topNodeType) return null;
    node.check();
    return node.toJSON() as JSONContent;
  } catch {
    return null;
  }
}

/** The ids of the pictures in a document, each one once. */
export function collectImageIds(content: JSONContent): string[] {
  const ids = new Set<string>();
  const visit = (node: JSONContent) => {
    if (node.type === ImageNode.name && node.attrs?.imageId) ids.add(node.attrs.imageId);
    node.content?.forEach(visit);
  };
  visit(content);
  return [...ids];
}

export function hasText(content: JSONContent): boolean {
  if (content.text?.trim()) return true;
  return content.content?.some(hasText) ?? false;
}

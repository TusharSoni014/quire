import type { JSONContent } from "@tiptap/core";
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  TextRun,
  type ILevelsOptions,
  type INumberingOptions,
  type IParagraphOptions,
  type ParagraphChild,
} from "docx";

/** A picture in a form that every version of Word can show. */
export type WordImage = { type: "png" | "jpg"; data: Uint8Array; width: number; height: number };

/** The space between the margins of an A4 page, in the pixels Word uses. */
const PAGE_WIDTH = 600;
const PAGE_HEIGHT = 860;
/** Word measures in twentieths of a point. This is one step of a list. */
const STEP = 360;
const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3];
const SAFE_LINK = /^(https?|mailto|tel):/i;

type Place = { depth: number; isQuote: boolean; list?: { reference: string; level: number; isFirst: boolean } };

export function toWord(content: JSONContent, title: string, images: Map<string, WordImage>): Promise<Blob> {
  const lists: INumberingOptions["config"][number][] = [];

  const paragraph = ({ depth, isQuote, list }: Place, options: IParagraphOptions) =>
    new Paragraph({
      ...(list?.isFirst
        ? { numbering: { reference: list.reference, level: list.level } }
        : depth > 0
          ? { indent: { left: depth * STEP } }
          : {}),
      ...(isQuote
        ? { border: { left: { style: BorderStyle.SINGLE, size: 18, color: "D6CBFB", space: 12 } } }
        : {}),
      spacing: { after: list ? 60 : 160 },
      ...options,
    });

  const blocks = (nodes: JSONContent[] | undefined, place: Place): Paragraph[] =>
    (nodes ?? []).flatMap((node, index) => {
      // Only the first line of a list item has the bullet or number.
      const here = place.list && index > 0 ? { ...place, list: { ...place.list, isFirst: false } } : place;
      switch (node.type) {
        case "paragraph":
          return [paragraph(here, { children: runs(node.content) })];
        case "heading":
          return [
            paragraph(here, {
              heading: HEADINGS[(node.attrs?.level ?? 1) - 1],
              children: runs(node.content),
              spacing: { before: 280, after: 120 },
              keepNext: true,
            }),
          ];
        case "blockquote":
          return blocks(node.content, { ...here, depth: here.depth + 1, isQuote: true });
        case "bulletList":
        case "orderedList": {
          // A list inside a list goes one level deeper, up to the nine that Word has.
          const level = Math.min(place.list ? place.list.level + 1 : place.depth, 8);
          const reference = `list-${lists.length}`;
          lists.push({ reference, levels: levels(node.type === "orderedList", node.attrs?.start ?? 1) });
          return (node.content ?? []).flatMap((item) =>
            blocks(item.content, { depth: level + 1, isQuote: here.isQuote, list: { reference, level, isFirst: true } }),
          );
        }
        case "codeBlock": {
          const lines = (node.content ?? []).map((part) => part.text ?? "").join("").split("\n");
          return [
            paragraph(here, {
              shading: { type: ShadingType.CLEAR, fill: "F3F0FC" },
              children: lines.map((text, line) => new TextRun({ text, font: "Consolas", size: 20, break: line ? 1 : 0 })),
            }),
          ];
        }
        case "horizontalRule":
          return [paragraph(here, { thematicBreak: true, children: [] })];
        case "image": {
          const image = images.get(node.attrs?.imageId);
          if (!image) return [];
          const scale = Math.min(1, PAGE_WIDTH / image.width, PAGE_HEIGHT / image.height);
          const text = String(node.attrs?.alt || "Image");
          return [
            paragraph(here, {
              children: [
                new ImageRun({
                  type: image.type,
                  data: image.data,
                  transformation: { width: Math.round(image.width * scale), height: Math.round(image.height * scale) },
                  altText: { name: text, title: text, description: text },
                }),
              ],
            }),
          ];
        }
        default:
          return blocks(node.content, here);
      }
    });

  const children = blocks(content.content, { depth: 0, isQuote: false });
  return Packer.toBlob(
    new Document({
      title,
      creator: "Quire",
      styles: { default: { document: { run: { size: 23 }, paragraph: { spacing: { line: 300 } } } } },
      numbering: { config: lists },
      sections: [{ children }],
    }),
  );
}

const levels = (isNumbered: boolean, start: number): ILevelsOptions[] =>
  Array.from({ length: 9 }, (_, level) => ({
    level,
    format: isNumbered ? LevelFormat.DECIMAL : LevelFormat.BULLET,
    text: isNumbered ? `%${level + 1}.` : ["•", "◦", "▪"][level % 3],
    start,
    alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: (level + 1) * STEP, hanging: STEP } } },
  }));

function runs(nodes: JSONContent[] = []): ParagraphChild[] {
  return nodes.map((node) => {
    if (node.type === "hardBreak") return new TextRun({ break: 1 });
    const marks = new Map((node.marks ?? []).map((mark) => [mark.type, mark.attrs]));
    const href = String(marks.get("link")?.href ?? "");
    const isLink = SAFE_LINK.test(href);
    const run = new TextRun({
      text: node.text ?? "",
      bold: marks.has("bold") || undefined,
      italics: marks.has("italic") || undefined,
      strike: marks.has("strike") || undefined,
      underline: marks.has("underline") || isLink ? {} : undefined,
      color: isLink ? "0D4A39" : undefined,
      ...(marks.has("code") ? { font: "Consolas", shading: { type: ShadingType.CLEAR, fill: "F3F0FC" } } : {}),
    });
    return isLink ? new ExternalHyperlink({ link: href, children: [run] }) : run;
  });
}

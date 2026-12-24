import type { JSONContent } from "@tiptap/core";

/** One line of the small page shown on a document's cover. */
export type PreviewLine = { kind: "heading" | "text" | "item" | "image"; text: string };

const MAX_LINES = 9;
const MAX_CHARACTERS = 160;

/** Reads the first lines of a document, for showing it without loading all of it. */
export function previewOf(blocks: JSONContent[]): PreviewLine[] {
  const lines: PreviewLine[] = [];

  const add = (kind: PreviewLine["kind"], node: JSONContent) => {
    const text = textOf(node).replace(/\s+/g, " ").trim().slice(0, MAX_CHARACTERS);
    if (text && lines.length < MAX_LINES) lines.push({ kind, text });
  };
  const visit = (node: JSONContent, isInList: boolean) => {
    if (lines.length >= MAX_LINES) return;
    if (node.type === "image") lines.push({ kind: "image", text: "" });
    else if (node.type === "heading") add("heading", node);
    else if (node.type === "paragraph" || node.type === "codeBlock") add(isInList ? "item" : "text", node);
    else node.content?.forEach((child) => visit(child, isInList || node.type === "listItem"));
  };
  blocks.forEach((block) => visit(block, false));
  return lines;
}

function textOf(node: JSONContent): string {
  if (node.type === "hardBreak") return " ";
  return node.text ?? (node.content ?? []).map(textOf).join("");
}

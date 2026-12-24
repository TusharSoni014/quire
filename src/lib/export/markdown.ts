import type { JSONContent } from "@tiptap/core";

type Mark = NonNullable<JSONContent["marks"]>[number];

/** From the outside in, so that marks which start together also nest the same way. */
const ORDER = ["link", "bold", "italic", "strike", "underline", "code"];

/** Writes a document as Markdown. `imagePath` says where each picture is. */
export function toMarkdown(content: JSONContent, imagePath: (imageId: string) => string | null): string {
  const blocks = (nodes: JSONContent[] | undefined) =>
    (nodes ?? []).map(block).filter((text) => text !== null).join("\n\n");

  const block = (node: JSONContent): string | null => {
    switch (node.type) {
      case "paragraph":
        return escapeStart(inline(node.content));
      case "heading":
        return `${"#".repeat(node.attrs?.level ?? 1)} ${inline(node.content).replaceAll("\\\n", " ")}`;
      case "blockquote":
        return prefix(blocks(node.content), "> ", "> ");
      case "bulletList":
        return (node.content ?? []).map((item) => prefix(blocks(item.content), "- ", "  ")).join("\n");
      case "orderedList":
        return (node.content ?? [])
          .map((item, index) => {
            const number = `${(node.attrs?.start ?? 1) + index}. `;
            return prefix(blocks(item.content), number, " ".repeat(number.length));
          })
          .join("\n");
      case "codeBlock": {
        const code = (node.content ?? []).map((part) => part.text ?? "").join("");
        const fence = "`".repeat(Math.max(3, longestRun(code, "`") + 1));
        return `${fence}${node.attrs?.language ?? ""}\n${code}\n${fence}`;
      }
      case "horizontalRule":
        return "---";
      case "image": {
        const path = imagePath(node.attrs?.imageId);
        return path ? `![${escape(node.attrs?.alt ?? "")}](${path})` : null;
      }
      default:
        return blocks(node.content);
    }
  };
  return `${blocks(content.content)}\n`;
}

function inline(nodes: JSONContent[] = []) {
  let written = "";
  let open: Mark[] = [];

  // Markdown wants its signs right against the words, so spaces move outside them.
  const close = (keep: number) => {
    const ending = open.slice(keep).reverse().map(closing).join("");
    const text = written.trimEnd();
    if (ending) written = text + ending + written.slice(text.length);
    open = open.slice(0, keep);
  };

  for (const node of nodes) {
    if (node.type === "hardBreak") {
      written += "\\\n";
      continue;
    }
    const text = node.text ?? "";
    const marks = [...(node.marks ?? [])].sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
    let same = 0;
    while (same < open.length && same < marks.length && isSame(open[same], marks[same])) same += 1;
    if (!text.trim()) {
      // A space on its own can't carry a mark.
      close(same);
      written += text;
      continue;
    }
    close(same);
    const isCode = marks.some((mark) => mark.type === "code");
    const start = isCode ? "" : (text.match(/^\s+/)?.[0] ?? "");
    written += start + marks.slice(same).map(opening).join("");
    open = marks;
    written += isCode ? codeSpan(text) : escape(text.slice(start.length));
  }
  close(0);
  return written;
}

const isSame = (a: Mark, b: Mark) => a.type === b.type && a.attrs?.href === b.attrs?.href;

const SIGNS: Record<string, [string, string]> = {
  bold: ["**", "**"],
  italic: ["*", "*"],
  strike: ["~~", "~~"],
  underline: ["<u>", "</u>"],
};
const opening = (mark: Mark) => (mark.type === "link" ? "[" : (SIGNS[mark.type]?.[0] ?? ""));
const closing = (mark: Mark) =>
  mark.type === "link" ? `](<${String(mark.attrs?.href ?? "").replace(/[<>\n]/g, encodeURIComponent)}>)` : (SIGNS[mark.type]?.[1] ?? "");

const longestRun = (text: string, character: string) =>
  Math.max(0, ...[...text.matchAll(new RegExp(`${character}+`, "g"))].map(([run]) => run.length));

function codeSpan(text: string) {
  const fence = "`".repeat(longestRun(text, "`") + 1);
  const space = text.startsWith("`") || text.endsWith("`") ? " " : "";
  return `${fence}${space}${text}${space}${fence}`;
}

const escape = (text: string) => text.replace(/[\\`*_[\]<~]/g, "\\$&").replace(/&(?=#?\w+;)/g, "\\&");

/** A paragraph that begins like a list, heading or quote is still a paragraph. */
const escapeStart = (text: string) =>
  text
    .replace(/^(#{1,6}(?=\s|$)|>|[-+](?=\s|$)|-{3,}|={3,})/gm, "\\$1")
    .replace(/^(\d{1,9})([.)])(?=\s|$)/gm, "$1\\$2");

const prefix = (text: string, first: string, rest: string) =>
  text
    .split("\n")
    .map((line, index) => (index === 0 ? first + line : line ? rest + line : rest.trimEnd()))
    .join("\n");

import type { JSONContent } from "@tiptap/core";

import { renderContent } from "@/lib/editor/render";

const PRINT_STYLES = `
  @page { margin: 20mm 18mm; }
  html, body { background: #fff; margin: 0; }
  .quire-page { font-size: 11pt; }
  .quire-page img { display: block; max-width: 100%; height: auto; max-height: 240mm; break-inside: avoid; }
  .quire-page :is(h1, h2, h3) { break-after: avoid; }
  .quire-page :is(pre, blockquote, li) { break-inside: avoid; }
`;

let frame: HTMLIFrameElement | null = null;

/** The page to print, in a frame of its own. Resolves once its fonts and pictures are there. */
export async function openPrintPage(
  content: JSONContent,
  documentId: string,
  title: string,
  findImage: (imageId: string) => string | null,
) {
  frame?.remove();
  const page = document.implementation.createHTMLDocument(title);
  page.documentElement.className = document.documentElement.className;
  page.documentElement.lang = document.documentElement.lang;
  for (const style of document.querySelectorAll('link[rel="stylesheet"], style')) {
    page.head.append(page.importNode(style, true));
  }
  const print = page.createElement("style");
  print.textContent = PRINT_STYLES;
  page.head.append(print);
  const text = page.createElement("div");
  text.className = "quire-page";
  text.append(page.importNode(renderContent(content, documentId, findImage), true));
  page.body.append(text);

  const created = document.createElement("iframe");
  frame = created;
  created.title = "Page to print";
  created.tabIndex = -1;
  created.setAttribute("aria-hidden", "true");
  // It keeps a real size, because some browsers print a hidden frame as an empty page.
  created.style.cssText = "position:fixed;top:0;left:-10000px;width:794px;height:1123px;border:0";
  const loaded = new Promise((resolve) => created.addEventListener("load", resolve, { once: true }));
  created.srcdoc = `<!doctype html>${page.documentElement.outerHTML}`;
  document.body.append(created);
  await loaded;
  await created.contentDocument?.fonts.ready;
  return created;
}

/**
 * Opens the browser's print window, where "Save as PDF" makes the file. The
 * browser lays the page out itself, so every language and font it can show
 * comes out right, and the text in the PDF can be selected and searched.
 */
export async function printContent(...page: Parameters<typeof openPrintPage>) {
  const { contentWindow } = await openPrintPage(...page);
  // The suggested file name comes from the title of the main page.
  const before = document.title;
  document.title = page[2];
  window.setTimeout(() => (document.title = before), 2_000);
  contentWindow?.focus();
  contentWindow?.print();
}

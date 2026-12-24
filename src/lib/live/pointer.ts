import type { PointerPlace } from "@/lib/live/notice";

const share = (value: number, from: number, size: number) =>
  size === 0 ? 0 : Math.min(1, Math.max(0, (value - from) / size));

/**
 * Where a mouse is, told by the block of text it is on. Everyone's page has a
 * different width, so plain coordinates would point at other words for others.
 */
export function placeOfPointer(sheet: Element, text: Element, x: number, y: number): PointerPlace | null {
  const blocks = [...text.children];
  if (blocks.length === 0) return null;
  let block = blocks.findIndex((element) => y < element.getBoundingClientRect().bottom);
  if (block === -1) block = blocks.length - 1;
  const area = blocks[block].getBoundingClientRect();
  const page = sheet.getBoundingClientRect();
  return {
    block,
    down: round(share(y, area.top, area.height)),
    across: round(share(x, page.left, page.width)),
  };
}

/** The same place on this page, measured from the corner of the sheet. */
export function pointAt(sheet: Element, text: Element, { block, down, across }: PointerPlace) {
  const element = text.children[Math.min(Math.max(0, Math.floor(block)), text.children.length - 1)];
  if (!element) return null;
  const area = element.getBoundingClientRect();
  const page = sheet.getBoundingClientRect();
  return { x: across * page.width, y: area.top - page.top + down * area.height, isRight: across > 0.75 };
}

const round = (value: number) => Math.round(value * 1000) / 1000;

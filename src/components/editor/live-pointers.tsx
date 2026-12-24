"use client";

import type { Editor } from "@tiptap/react";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type * as Y from "yjs";

import type { LiveNotice, PointerPlace } from "@/lib/live/notice";
import { placeOfPointer, pointAt } from "@/lib/live/pointer";
import { useLiveStore } from "@/stores/live-store";

const SEND_EVERY_MS = 50;

/** Tells the others where the mouse is, while someone else is here to see it. */
export function useSendPointer(
  sheet: RefObject<HTMLDivElement | null>,
  editor: Editor | null,
  text: Y.Doc,
  send: (notice: LiveNotice) => void,
) {
  const isShared = useLiveStore((state) => state.people.length > 0);
  useEffect(() => {
    const page = sheet.current;
    if (!page || !editor || !isShared) return;
    let latest: PointerEvent | null = null;
    let timer: number | null = null;

    const tell = () => {
      timer = null;
      if (!latest || editor.isDestroyed) return;
      const at = placeOfPointer(page, editor.view.dom, latest.clientX, latest.clientY);
      if (at) send({ what: "pointer", client: text.clientID, at });
    };
    const onMove = (event: PointerEvent) => {
      // A finger on a phone is not a place someone is looking at.
      if (event.pointerType !== "mouse") return;
      latest = event;
      timer ??= window.setTimeout(tell, SEND_EVERY_MS);
    };
    const onLeave = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      latest = null;
      send({ what: "pointer", client: text.clientID, at: null });
    };
    page.addEventListener("pointermove", onMove);
    page.addEventListener("pointerleave", onLeave);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      page.removeEventListener("pointermove", onMove);
      page.removeEventListener("pointerleave", onLeave);
    };
  }, [editor, isShared, send, sheet, text]);
}

/** The other people's mice, over the page. */
export function LivePointers({ editor }: { editor: Editor }) {
  const people = useLiveStore((state) => state.people);
  const pointers = useLiveStore((state) => state.pointers);

  return (
    // It covers the page exactly and cuts off the rest, so a name never makes the page wider.
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {people.map((person) => {
        const place = pointers[person.client];
        return place ? (
          <Pointer key={person.client} editor={editor} place={place} name={person.name} colour={person.colour} />
        ) : null;
      })}
    </div>
  );
}

function Pointer({
  editor,
  place,
  name,
  colour,
}: {
  editor: Editor;
  place: PointerPlace;
  name: string;
  colour: string;
}) {
  const element = useRef<HTMLDivElement>(null);
  const [isRight, setIsRight] = useState(false);

  useLayoutEffect(() => {
    const sheet = element.current?.closest("[data-sheet]");
    const point = sheet && !editor.isDestroyed ? pointAt(sheet, editor.view.dom, place) : null;
    if (!element.current || !point) return;
    element.current.style.transform = `translate(${point.x}px, ${point.y}px)`;
    setIsRight(point.isRight);
  }, [editor, place]);

  return (
    <div ref={element} className="absolute top-0 left-0 transition-transform duration-75 ease-linear">
      <svg viewBox="0 0 16 18" className="absolute w-4" style={{ color: colour }}>
        <path d="M1 1l13.2 6.6-5.9 1.9-2.9 6.3z" fill="currentColor" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <span
        style={{ backgroundColor: colour }}
        className={`absolute top-4 max-w-40 truncate rounded-full px-2 py-0.5 text-xs font-medium text-white ${isRight ? "right-0" : "left-3"}`}
      >
        {name}
      </span>
    </div>
  );
}

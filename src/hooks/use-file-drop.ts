"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";

const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");
/** Browsers repeat "dragover" while files are held over the page, and just stop when they leave. */
const GONE_AFTER_MS = 160;

/**
 * Takes files dropped anywhere on the page. Without this, a file that misses
 * the text would open in place of the document.
 */
export function useFileDrop(onFiles: ((files: File[]) => void) | null) {
  const [isOver, setIsOver] = useState(false);
  const timer = useRef<number | null>(null);

  const stopSoon = (delay: number) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setIsOver(false), delay);
  };
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  return {
    isOver: isOver && onFiles !== null,
    dropArea: {
      onDragOver: (event: DragEvent) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = onFiles ? "copy" : "none";
        setIsOver(true);
        stopSoon(GONE_AFTER_MS);
      },
      onDrop: (event: DragEvent) => {
        if (!hasFiles(event)) return;
        stopSoon(0);
        // The editor has already taken files that were dropped on the text.
        if (event.defaultPrevented) return;
        event.preventDefault();
        onFiles?.([...event.dataTransfer.files]);
      },
    },
  };
}

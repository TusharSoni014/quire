import { ImageIcon } from "lucide-react";

import type { Cloth } from "@/lib/cloth";
import type { PreviewLine } from "@/lib/editor/preview";
import { cn } from "@/lib/utils";

/** A row of thread stitches, filling the height of its box. */
export function Stitches({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={cn("h-full w-1 overflow-visible", className)}>
      <line x1="50%" y1="6" x2="50%" y2="100%" stroke="var(--stitch)" strokeWidth="3" strokeLinecap="round" strokeDasharray="11 12" />
    </svg>
  );
}

/**
 * A small cloth-bound book. Its cover swings open to the first lines when the
 * pointer or keyboard focus is on the nearest `.opens-book` around it.
 * It is a picture only: whatever it stands for is named by the link beside it.
 */
export function Book({
  cloth,
  title,
  note,
  preview,
  className,
}: {
  cloth: Cloth;
  title: string;
  note?: string;
  preview: PreviewLine[];
  className?: string;
}) {
  return (
    <span aria-hidden="true" data-cloth={cloth} className={cn("book", className)}>
      <span className="book-page">
        {preview.length === 0 ? <span className="text-muted-foreground">Nothing written yet</span> : null}
        {preview.map((line, index) =>
          line.kind === "image" ? (
            <span key={index} className="flex h-10 items-center justify-center bg-lilac text-primary">
              <ImageIcon className="size-4" />
            </span>
          ) : (
            <span
              key={index}
              className={cn(
                line.kind === "heading" && "font-bold",
                line.kind === "item" && "pl-2.5 before:-ml-2.5 before:inline-block before:w-2.5 before:content-['•']",
              )}
            >
              {line.text}
            </span>
          ),
        )}
      </span>
      <span className="book-cover">
        <span className="book-label">
          <span className="line-clamp-4 text-[0.9375rem] leading-[1.2] font-semibold text-balance [overflow-wrap:anywhere] sm:text-[1.0625rem]">{title}</span>
          {note ? <span className="mt-2 block truncate font-sans text-xs text-muted-foreground">{note}</span> : null}
        </span>
      </span>
      <span className="book-spine">
        <Stitches />
      </span>
    </span>
  );
}

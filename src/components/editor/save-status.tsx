"use client";

import { AlertCircleIcon, CheckIcon, CircleDashedIcon, Loader2Icon, LockIcon } from "lucide-react";

import { useEditorStore } from "@/stores/editor-store";

/** One line that always says where the person's work is. */
export function SaveStatus({ onReview }: { onReview: () => void }) {
  const save = useEditorStore((state) => state.save);
  const isBackedUp = useEditorStore((state) => state.isBackedUp);
  const uploading = useEditorStore(
    (state) => Object.values(state.images).filter((image) => image.status === "uploading").length,
  );

  return (
    <div aria-live="polite" className="flex items-center gap-1.5 text-sm whitespace-nowrap text-muted-foreground [&_svg]:size-4 [&_svg]:shrink-0">
      {(() => {
        switch (save.status) {
          case "saved":
            return (
              <>
                <CheckIcon className="text-primary" /> Saved
              </>
            );
          case "dirty":
            return isBackedUp ? (
              <>
                <CircleDashedIcon />
                <span title={save.by === "me" ? "Your changes are kept in this browser until they are saved" : "Someone else's changes, saved with the next save"}>
                  Unsaved{save.by === "me" ? <span className="hidden 2xl:inline">, kept in this browser</span> : null}
                </span>
              </>
            ) : (
              <span className="flex items-center gap-1.5 text-destructive">
                <AlertCircleIcon /> Unsaved, no local copy
              </span>
            );
          case "saving":
            return (
              <>
                <Loader2Icon className="animate-spin" />
                {uploading === 0 ? (
                  "Saving…"
                ) : (
                  <>
                    <span className="max-[30rem]:hidden">
                      {uploading === 1 ? "Uploading image…" : `Uploading ${uploading} images…`}
                    </span>
                    <span className="min-[30rem]:hidden">Saving…</span>
                  </>
                )}
              </>
            );
          case "failed":
            return (
              <span className="flex items-center gap-1.5 text-destructive" title={save.message}>
                <AlertCircleIcon /> Couldn&apos;t save
              </span>
            );
          case "conflict":
            return (
              <button
                type="button"
                onClick={onReview}
                className="flex items-center gap-1.5 rounded-md font-medium text-destructive underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
              >
                <AlertCircleIcon /> Newer version exists
              </button>
            );
          case "locked":
            return (
              <button
                type="button"
                onClick={onReview}
                className="flex items-center gap-1.5 rounded-md font-medium text-destructive underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
              >
                <LockIcon /> Can&apos;t save here
              </button>
            );
        }
      })()}
    </div>
  );
}

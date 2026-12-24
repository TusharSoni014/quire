"use client";

import { useQuery } from "@tanstack/react-query";
import type { JSONContent } from "@tiptap/core";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";
import { renderContent } from "@/lib/editor/render";
import { displayName, formatExactly, formatWhen } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Every saved version, with a look at each one and a way to bring it back. */
export function HistoryDialog({
  documentId,
  open,
  onOpenChange,
  onRestore,
}: {
  documentId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRestore: (content: JSONContent) => Promise<void>;
}) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  // Starts at the newest version each time it opens. Closing changes nothing on screen.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setChosen(null);
  }

  const versions = useQuery({
    queryKey: ["versions", documentId],
    queryFn: () => api.listVersions(documentId),
    enabled: open,
    staleTime: 0,
  });
  const newest = versions.data?.[0]?.version;
  const shown = chosen ?? newest;
  const version = useQuery({
    queryKey: ["version", documentId, shown],
    queryFn: () => api.getVersion(documentId, shown!),
    enabled: open && shown !== undefined,
    staleTime: Infinity,
  });

  const restore = async () => {
    if (!version.data) return;
    setIsRestoring(true);
    await onRestore(version.data.content);
    setIsRestoring(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(46rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogHeader className="border-b px-5 py-4 pr-12">
          <DialogTitle>Version history</DialogTitle>
          <DialogDescription>A version is kept each time someone saves.</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          <div className="max-h-44 shrink-0 overflow-y-auto border-b p-2 sm:max-h-none sm:w-64 sm:border-r sm:border-b-0">
            {versions.isPending ? <p className="p-2 text-sm text-muted-foreground">Loading versions…</p> : null}
            {versions.isError ? <p className="p-2 text-sm text-destructive">{errorMessage(versions.error)}</p> : null}
            <ul className="grid gap-0.5">
              {versions.data?.map((entry) => (
                <li key={entry.version}>
                  <button
                    type="button"
                    aria-current={entry.version === shown}
                    onClick={() => setChosen(entry.version)}
                    className={cn(
                      "w-full rounded-md px-3 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset",
                      entry.version === shown ? "bg-selected" : "hover:bg-accent",
                    )}
                  >
                    <span className="block text-sm font-medium" title={formatExactly(entry.createdAt)}>
                      {entry.version === newest ? "Now" : formatWhen(entry.createdAt)}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {entry.savedBy ? displayName(entry.savedBy) : "First version"}, {formatExactly(entry.createdAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto bg-canvas p-4 sm:p-6">
            {version.isError ? (
              <p className="text-sm text-destructive">{errorMessage(version.error)}</p>
            ) : (
              <div className="mx-auto min-h-full max-w-2xl rounded-md bg-background p-6 sm:p-10">
                {version.data ? (
                  <Preview content={version.data.content} documentId={documentId} />
                ) : (
                  <p className="text-sm text-muted-foreground">Opening this version…</p>
                )}
              </div>
            )}
          </div>
        </div>
        <footer className="flex flex-wrap items-center justify-end gap-3 border-t px-5 py-3">
          <p className="mr-auto text-sm text-muted-foreground">
            {shown === newest ? "This is the document as it was last saved." : "Nothing is lost: what you have now stays in this list."}
          </p>
          <Button disabled={!version.data || shown === newest || isRestoring} onClick={() => void restore()}>
            {isRestoring ? "Restoring…" : "Restore this version"}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

function Preview({ content, documentId }: { content: JSONContent; documentId: string }) {
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    page.current?.replaceChildren(renderContent(content, documentId));
  }, [content, documentId]);
  return <div ref={page} className="quire-page" />;
}

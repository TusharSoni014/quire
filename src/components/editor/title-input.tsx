"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type RefObject } from "react";
import { toast } from "sonner";

import { api, errorMessage } from "@/lib/api";
import { announceChange } from "@/lib/document-cache";
import { MAX_TITLE_LENGTH } from "@/lib/validation";

/** Renames on Enter or when focus leaves. Escape puts the old title back. */
export function TitleInput({
  documentId,
  title,
  canRename,
  inputRef,
  onRenamed,
}: {
  documentId: string;
  title: string;
  canRename: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onRenamed: (title: string) => void;
}) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState(title);
  const [shownTitle, setShownTitle] = useState(title);
  if (title !== shownTitle) {
    // Renamed by someone else, or in another tab.
    setShownTitle(title);
    setValue(title);
  }

  const rename = useMutation({
    mutationFn: (next: string) => api.renameDocument(documentId, next),
    onSuccess: (saved) => {
      setValue(saved.title);
      onRenamed(saved.title);
      announceChange(queryClient, { id: documentId, what: "renamed" }, { title: saved.title });
    },
    onError: (error) => {
      setValue(title);
      toast.error(errorMessage(error));
    },
  });

  if (!canRename) return <h1 className="truncate font-heading text-xl font-bold tracking-tight">{title}</h1>;

  return (
    <span className="relative -ml-2 inline-grid max-w-full min-w-0">
      {/* An invisible copy of the text gives the field the width of its title. */}
      <span aria-hidden="true" className="invisible col-start-1 row-start-1 truncate border px-2 font-heading text-xl font-bold tracking-tight whitespace-pre">
        {value || "Untitled document"}
      </span>
      <input
        ref={inputRef}
        value={value}
        aria-label="Document title"
        placeholder="Untitled document"
        maxLength={MAX_TITLE_LENGTH}
        className="col-start-1 row-start-1 w-full min-w-0 truncate rounded-md border border-transparent bg-transparent px-2 font-heading text-xl font-bold tracking-tight outline-none hover:border-input focus:border-ring focus:ring-3 focus:ring-ring/20"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") {
            event.currentTarget.value = title;
            setValue(title);
            event.currentTarget.blur();
          }
        }}
        onBlur={(event) => {
          const next = event.currentTarget.value.trim();
          if (next !== title) rename.mutate(next);
          else setValue(title);
        }}
      />
    </span>
  );
}

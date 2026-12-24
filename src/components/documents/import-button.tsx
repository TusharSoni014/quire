"use client";

import { FileUpIcon } from "lucide-react";
import { useRef } from "react";

import { Button } from "@/components/ui/button";
import { IMPORT_ACCEPT } from "@/lib/import-rules";

export function ImportButton({
  isPending,
  onPick,
}: {
  isPending: boolean;
  onPick: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={IMPORT_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label="File to import"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared so that picking the same file again still counts as a change.
          event.target.value = "";
          if (file) onPick(file);
        }}
      />
      <Button
        variant="outline"
        className="h-10 px-4"
        disabled={isPending}
        onClick={() => input.current?.click()}
      >
        <FileUpIcon /> {isPending ? "Importing…" : "Import a file"}
      </Button>
    </>
  );
}

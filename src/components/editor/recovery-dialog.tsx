"use client";

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { formatWhen } from "@/lib/format";

/** Why someone's own text can't simply be saved over the document. */
export type Recovery =
  | { kind: "conflict"; editedBy: string | null; editedAt: string }
  | { kind: "outdatedDraft"; editedAt: number }
  | { kind: "locked"; message: string };

function describe(recovery: Recovery) {
  switch (recovery.kind) {
    case "conflict":
      return {
        title: "There's a newer version",
        text: `${recovery.editedBy ?? "Someone"} saved this document ${formatWhen(recovery.editedAt)}, after you opened it. Nothing has been overwritten. What should happen to your changes?`,
        discard: "Use the newer version",
      };
    case "outdatedDraft":
      return {
        title: "You left unsaved changes here",
        text: `This browser kept changes from ${formatWhen(new Date(recovery.editedAt).toISOString())}, but the document has moved on since then. You can keep your text as a separate document.`,
        discard: "Discard my changes",
      };
    case "locked":
      return {
        title: "You can't save to this document",
        text: `${recovery.message} Your text is still in this browser, and you can keep it as a document of your own.`,
        discard: "Go to my documents",
      };
  }
}

export function RecoveryDialog({
  open,
  recovery,
  isBusy,
  onOpenChange,
  onKeepCopy,
  onDiscard,
}: {
  open: boolean;
  /** Stays set while the dialog closes. */
  recovery: Recovery | null;
  isBusy: boolean;
  onOpenChange: (open: boolean) => void;
  onKeepCopy: () => void;
  onDiscard: () => void;
}) {
  if (!recovery) return null;
  const { title, text, discard } = describe(recovery);

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="outline" disabled={isBusy} onClick={onDiscard}>
            {discard}
          </Button>
          <Button disabled={isBusy} onClick={onKeepCopy}>
            {isBusy ? "Working…" : "Keep mine as a copy"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

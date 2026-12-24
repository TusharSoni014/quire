"use client";

import { useState } from "react";

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

type Phase = "idle" | "saving" | "failed";

export function LeaveDialog({
  open,
  onStay,
  onLeave,
  onSave,
}: {
  open: boolean;
  onStay: () => void;
  onLeave: () => void;
  /** Resolves to true when everything is saved. */
  onSave: () => Promise<boolean>;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [wasOpen, setWasOpen] = useState(open);
  // Reset on opening, not on closing, so nothing changes while it animates out.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setPhase("idle");
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && phase !== "saving" && onStay()}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
          <AlertDialogDescription>
            Your latest changes aren&apos;t saved to Quire yet. If you leave now, they stay in this
            browser and come back when you open the document here again.
          </AlertDialogDescription>
          {phase === "failed" ? (
            <p role="alert" className="text-sm text-destructive">
              That save didn&apos;t go through. You can try again, or leave and finish later.
            </p>
          ) : null}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="ghost" disabled={phase === "saving"} onClick={onStay}>
            Stay
          </Button>
          <Button variant="outline" disabled={phase === "saving"} onClick={onLeave}>
            Leave
          </Button>
          <Button
            disabled={phase === "saving"}
            onClick={async () => {
              setPhase("saving");
              if (await onSave()) onLeave();
              else setPhase("failed");
            }}
          >
            {phase === "saving" ? "Saving…" : "Save and leave"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { hasUnsavedWork } from "@/lib/editor/save-machine";
import { useEditorStore } from "@/stores/editor-store";

/**
 * Asks before leaving the editor with unsaved work. `leave` runs its action at
 * once when everything is saved, and otherwise holds it until the person decides.
 * The browser's Back button is covered too.
 */
export function useLeaveGuard({ onBack }: { onBack: () => void }) {
  const [isAsking, setIsAsking] = useState(false);
  const pending = useRef<() => void>(() => {});
  const hasGuardEntry = useRef(false);
  const isLeaving = useRef(false);
  const isUnsaved = useEditorStore((state) => hasUnsavedWork(state.save));

  const proceed = useCallback(() => {
    isLeaving.current = true;
    setIsAsking(false);
    pending.current();
  }, []);

  /** Leaves without asking, for when the person has already decided. */
  const proceedWith = useCallback(
    (action: () => void) => {
      pending.current = action;
      proceed();
    },
    [proceed],
  );

  const leave = useCallback(
    (action: () => void) => {
      pending.current = action;
      if (hasUnsavedWork(useEditorStore.getState().save)) setIsAsking(true);
      else proceed();
    },
    [proceed],
  );

  // Browsers can't cancel Back. Instead, the first edit adds a second history
  // entry for this same page, so Back lands here and there is time to ask.
  useEffect(() => {
    if (!isUnsaved || hasGuardEntry.current) return;
    hasGuardEntry.current = true;
    window.history.pushState(window.history.state, "", window.location.href);
  }, [isUnsaved]);

  useEffect(() => {
    const onPopState = () => {
      if (!hasGuardEntry.current || isLeaving.current) return;
      if (hasUnsavedWork(useEditorStore.getState().save)) {
        window.history.pushState(window.history.state, "", window.location.href);
        leave(onBack);
      } else {
        // Everything is saved, so the extra entry is skipped and Back works normally.
        isLeaving.current = true;
        window.history.back();
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [leave, onBack]);

  const stay = useCallback(() => setIsAsking(false), []);
  return { isAsking, leave, proceed, proceedWith, stay };
}

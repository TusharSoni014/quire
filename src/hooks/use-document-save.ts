"use client";

import type { Editor } from "@tiptap/react";
import { useCallback, useEffect, useRef } from "react";
import * as Y from "yjs";

import { api, ApiRequestError, errorMessage } from "@/lib/api";
import { fromBase64, toBase64 } from "@/lib/bytes";
import { imagesCollected } from "@/lib/editor/add-images";
import { clearDraft, storeDraft, storeDraftImage } from "@/lib/editor/draft";
import { FROM_SERVER, momentOf, openStates } from "@/lib/editor/merge";
import { canSave, hasUnsavedWork, type RemoteChange } from "@/lib/editor/save-machine";
import { collectImageIds } from "@/lib/editor/schema";
import { uploadImages } from "@/lib/editor/upload-images";
import { useEditorStore } from "@/stores/editor-store";

const BACKUP_DELAY_MS = 400;

/** What the server has after a save, and the mark that tells others about it. */
export type Saved = { version: number; state: string; moment: string };

/**
 * Keeps an open document safe in two places: every edit goes to this browser
 * within half a second, and to the server on the person's autosave interval,
 * on Ctrl+S, or when they press Save.
 */
export function useDocumentSave({
  editor,
  text,
  origin,
  documentId,
  userId,
  autosaveMinutes,
  onSaved,
}: {
  editor: Editor | null;
  text: Y.Doc;
  origin: number;
  documentId: string;
  userId: string;
  autosaveMinutes: number;
  onSaved: (saved: Saved) => void;
}) {
  const backupTimer = useRef<number | null>(null);
  const backedUpImages = useRef(new Set<string>());
  const isWaitingToSave = useEditorStore((state) => canSave(state.save));
  const isUnsaved = useEditorStore((state) => hasUnsavedWork(state.save));

  /** Pictures go first, so a local copy never points at one that isn't there. */
  const backUpImages = useCallback(
    async (ids: string[]) => {
      const { images } = useEditorStore.getState();
      const results = await Promise.all(
        ids.map(async (id) => {
          const image = images[id];
          if (!image || image.status === "stored" || backedUpImages.current.has(id)) return true;
          if (image.status === "preparing") return false;
          const isStored = await storeDraftImage(userId, documentId, { id, blob: image.blob });
          if (isStored) backedUpImages.current.add(id);
          return isStored;
        }),
      );
      return results.every(Boolean);
    },
    [documentId, userId],
  );

  const backUpNow = useCallback(async () => {
    if (backupTimer.current !== null) window.clearTimeout(backupTimer.current);
    backupTimer.current = null;
    if (!editor || editor.isDestroyed) return;

    const { session, setBackedUp } = useEditorStore.getState();
    if (!hasUnsavedWork(useEditorStore.getState().save)) return;
    const content = editor.getJSON();
    const hasImages = await backUpImages(collectImageIds(content));

    // A save may have finished while the pictures were being written.
    const { save, session: current } = useEditorStore.getState();
    if (current !== session || !hasUnsavedWork(save)) return;
    const hasText = await storeDraft(userId, documentId, {
      content,
      state: Y.encodeStateAsUpdate(text),
      origin,
      editedAt: Date.now(),
    });
    setBackedUp(hasText && hasImages);
  }, [backUpImages, documentId, editor, origin, text, userId]);

  const forgetBackup = useCallback(async () => {
    if (backupTimer.current !== null) window.clearTimeout(backupTimer.current);
    backupTimer.current = null;
    backedUpImages.current.clear();
    await clearDraft(userId, documentId);
  }, [documentId, userId]);

  /** Resolves to true once nothing is left unsaved. */
  const saveNow = useCallback(async () => {
    const { save, session, dispatch: send } = useEditorStore.getState();
    if (!editor || !canSave(save)) return !hasUnsavedWork(save);
    // The answer can arrive after someone has left and opened another document.
    const dispatch: typeof send = (event) => {
      if (useEditorStore.getState().session === session) send(event);
    };

    dispatch({ type: "saveStarted" });
    try {
      await imagesCollected();
      const content = editor.getJSON();
      const sent = Y.encodeStateAsUpdate(text);
      // Pictures go up before the text that shows them, so nobody ever opens a
      // document with a picture that isn't there.
      await uploadImages(documentId, content);
      const { version, missing } = await api.saveText(documentId, { state: toBase64(sent), origin });
      const others = fromBase64(missing);
      if (useEditorStore.getState().session === session) Y.applyUpdate(text, others, FROM_SERVER);
      dispatch({ type: "saveSucceeded", version, at: Date.now() });
      const stored = openStates(sent, others);
      onSaved({
        version,
        state: toBase64(Y.encodeStateAsUpdate(stored)),
        moment: toBase64(momentOf(stored)),
      });
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === "CONFLICT") {
        dispatch({ type: "conflictFound", remote: error.details as RemoteChange });
      } else if (error instanceof ApiRequestError && [403, 404].includes(error.status)) {
        dispatch({ type: "accessLost", message: error.message });
      } else {
        dispatch({ type: "saveFailed", message: errorMessage(error) });
      }
      return false;
    }

    if (hasUnsavedWork(useEditorStore.getState().save)) {
      // Typing went on during the save: rebase the local copy on the new version.
      await backUpNow();
      return false;
    }
    await forgetBackup();
    return true;
  }, [backUpNow, documentId, editor, forgetBackup, onSaved, origin, text]);

  useEffect(() => {
    if (!editor?.isEditable) return;
    const onUpdate = (_update: Uint8Array, source: unknown, _text: Y.Doc, { local }: Y.Transaction) => {
      if (source === FROM_SERVER) return;
      useEditorStore.getState().dispatch({ type: "edited", by: local ? "me" : "others" });
      if (!hasUnsavedWork(useEditorStore.getState().save)) return;
      if (backupTimer.current !== null) window.clearTimeout(backupTimer.current);
      backupTimer.current = window.setTimeout(backUpNow, BACKUP_DELAY_MS);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") void backUpNow();
    };
    text.on("update", onUpdate);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      text.off("update", onUpdate);
      document.removeEventListener("visibilitychange", onHide);
      void backUpNow();
    };
  }, [backUpNow, editor, text]);

  // Someone else's save can include everything typed here. Then the local copy goes too.
  const wasUnsaved = useRef(isUnsaved);
  useEffect(() => {
    if (wasUnsaved.current && !isUnsaved) void forgetBackup();
    wasUnsaved.current = isUnsaved;
  }, [forgetBackup, isUnsaved]);

  useEffect(() => {
    if (!isWaitingToSave) return;
    const timer = window.setTimeout(saveNow, autosaveMinutes * 60_000);
    return () => window.clearTimeout(timer);
  }, [autosaveMinutes, isWaitingToSave, saveNow]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveNow();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [saveNow]);

  // Closing the tab or reloading: browsers only allow their own dialog here.
  useEffect(() => {
    if (!isUnsaved) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isUnsaved]);

  return { saveNow };
}

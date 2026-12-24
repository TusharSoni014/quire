"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import * as Y from "yjs";

import { api, ApiRequestError, type DocumentDetail } from "@/lib/api";
import { fromBase64 } from "@/lib/bytes";
import { documentKey, listenForChanges } from "@/lib/document-cache";
import { FROM_SERVER, isAtMoment, momentOf, openStates } from "@/lib/editor/merge";
import { hasUnsavedWork } from "@/lib/editor/save-machine";
import { useEditorStore } from "@/stores/editor-store";

/** Coming back to the tab again and again does not need a check every time. */
const CHECK_AGAIN_AFTER_MS = 10_000;

/**
 * Keeps an open document up to date without reloading it. What others saved is
 * merged into the text on the page, so nothing typed here is ever replaced.
 * Returns a function that checks right away.
 */
export function useFreshDocument({
  document: opened,
  text,
  onFresh,
  onReopen,
}: {
  document: DocumentDetail;
  text: Y.Doc;
  onFresh: (latest: DocumentDetail) => void;
  /** The role or the text's history changed, so the page has to be built again. */
  onReopen: () => void;
}) {
  const queryClient = useQueryClient();
  const checkedAt = useRef(0);
  const handlers = useRef({ onFresh, onReopen });
  useEffect(() => {
    handlers.current = { onFresh, onReopen };
  });

  const check = useCallback(async () => {
    const { session } = useEditorStore.getState();
    const isCurrent = () => useEditorStore.getState().session === session;
    checkedAt.current = Date.now();
    let latest: DocumentDetail;
    try {
      latest = await api.getDocument(opened.id);
    } catch (error) {
      const isGone = error instanceof ApiRequestError && [403, 404].includes(error.status);
      // With unsaved text here, the next save explains it and offers a copy instead.
      if (isGone && isCurrent() && !hasUnsavedWork(useEditorStore.getState().save)) {
        queryClient.removeQueries({ queryKey: documentKey(opened.id) });
        handlers.current.onReopen();
      }
      return;
    }
    if (!isCurrent()) return;
    const { save, dispatch } = useEditorStore.getState();
    const needsReopening = latest.origin !== opened.origin || latest.role !== opened.role;
    if (needsReopening) {
      // The same goes for this: the next save asks what to do with the unsaved text.
      if (hasUnsavedWork(save)) return;
      queryClient.setQueryData(documentKey(opened.id), latest);
      handlers.current.onReopen();
      return;
    }

    const state = fromBase64(latest.state);
    Y.applyUpdate(text, state, FROM_SERVER);
    if (latest.version > save.version) {
      const isAll = isAtMoment(text, momentOf(openStates(state)));
      dispatch({ type: "savedElsewhere", version: latest.version, at: Date.now(), isAll });
    }
    queryClient.setQueryData(documentKey(opened.id), latest);
    handlers.current.onFresh(latest);
  }, [opened.id, opened.origin, opened.role, queryClient, text]);

  useEffect(() => {
    const onVisible = () => {
      const isDue = Date.now() - checkedAt.current > CHECK_AGAIN_AFTER_MS;
      if (document.visibilityState === "visible" && isDue) void check();
    };
    // Opened from memory: show it at once, then make sure it is the latest.
    const readAt = queryClient.getQueryState(documentKey(opened.id))?.dataUpdatedAt ?? 0;
    if (Date.now() - readAt > CHECK_AGAIN_AFTER_MS) void check();

    const stopListening = listenForChanges((change) => {
      if (change.id === opened.id) void check();
    });
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopListening();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [check, opened.id, queryClient]);

  return check;
}

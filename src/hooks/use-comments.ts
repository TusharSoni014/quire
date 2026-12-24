"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, errorMessage, type NewComment } from "@/lib/api";
import type { LiveNotice } from "@/lib/live/notice";

export const commentsKey = (documentId: string) => ["comments", documentId] as const;

/** The comments of one document, and what can be done with them. */
export function useComments(documentId: string, send: (notice: LiveNotice) => void) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: commentsKey(documentId) });
  const onSuccess = () => {
    send({ what: "commented" });
    return refresh();
  };
  const onError = (error: unknown) => {
    toast.error(errorMessage(error));
    void refresh();
  };

  return {
    threads: useQuery({
      queryKey: commentsKey(documentId),
      queryFn: () => api.listComments(documentId),
      refetchOnWindowFocus: true,
    }),
    add: useMutation({
      mutationFn: (comment: NewComment) => api.addComment(documentId, comment),
      onSuccess,
    }),
    resolve: useMutation({
      mutationFn: ({ id, resolved }: { id: string; resolved: boolean }) =>
        api.resolveComment(documentId, id, resolved),
      onSuccess,
      onError,
    }),
    remove: useMutation({
      mutationFn: (id: string) => api.deleteComment(documentId, id),
      onSuccess,
      onError,
    }),
  };
}

export type Comments = ReturnType<typeof useComments>;

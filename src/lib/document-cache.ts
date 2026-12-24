import type { QueryClient } from "@tanstack/react-query";

import { api, type DocumentDetail } from "@/lib/api";

/**
 * What this browser remembers about documents, and what makes it look again.
 *
 * Documents open from memory. They are only read again after a change: one made
 * here, one made in another tab, or one the server reports when a document is
 * opened or its tab comes back to the front. That check is answered with an
 * empty 304 when nothing is new.
 */
export const documentsKey = ["documents"] as const;
export const documentKey = (id: string) => ["document", id] as const;

const KEPT_FOR_MS = 30 * 60_000;

export const documentQuery = (id: string) => ({
  queryKey: documentKey(id),
  queryFn: () => api.getDocument(id),
  staleTime: Infinity,
  gcTime: KEPT_FOR_MS,
});

export type DocumentChange = {
  id: string;
  what: "created" | "saved" | "renamed" | "shared" | "deleted";
};

let channel: BroadcastChannel | null = null;
const getChannel = () => {
  if (typeof BroadcastChannel === "undefined") return null;
  return (channel ??= new BroadcastChannel("quire:changes"));
};

/** Call after a change made here. `patch` is what is already known about the result. */
export function announceChange(
  queryClient: QueryClient,
  change: DocumentChange,
  patch?: Partial<DocumentDetail>,
) {
  if (change.what === "deleted") queryClient.removeQueries({ queryKey: documentKey(change.id) });
  else if (patch) {
    queryClient.setQueryData<DocumentDetail>(documentKey(change.id), (known) => known && { ...known, ...patch });
  }
  void queryClient.invalidateQueries({ queryKey: documentsKey });
  getChannel()?.postMessage(change);
}

/** Someone else changed it: what is remembered is read again the next time it is needed. */
export function forgetDocument(queryClient: QueryClient, id: string) {
  void queryClient.invalidateQueries({ queryKey: documentKey(id), refetchType: "none" });
  void queryClient.invalidateQueries({ queryKey: documentsKey });
}

/** Tells `onChange` about changes made in this browser's other tabs. */
export function listenForChanges(onChange: (change: DocumentChange) => void) {
  const changes = getChannel();
  if (!changes) return () => {};
  const listener = (event: MessageEvent<DocumentChange>) => onChange(event.data);
  changes.addEventListener("message", listener);
  return () => changes.removeEventListener("message", listener);
}

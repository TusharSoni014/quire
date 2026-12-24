"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect } from "react";
import { toast } from "sonner";
import { Awareness } from "y-protocols/awareness";

import { AuthShell } from "@/components/auth/auth-shell";
import { DocumentEditor } from "@/components/editor/document-editor";
import { EditorSkeleton } from "@/components/editor/editor-skeleton";
import { Button } from "@/components/ui/button";
import { errorMessage, type Person } from "@/lib/api";
import { fromBase64 } from "@/lib/bytes";
import { documentQuery } from "@/lib/document-cache";
import { clearDraft, decideOpening, loadDraft, loadDraftImages } from "@/lib/editor/draft";
import { can } from "@/lib/permissions";
import { useEditorStore } from "@/stores/editor-store";
import { useLiveStore } from "@/stores/live-store";

export type EditorUser = Person & { autosaveMinutes: number };

/**
 * Opens a document from memory when it is there, together with any local draft,
 * then hands over to the editor.
 */
export function DocumentScreen({ documentId, user }: { documentId: string; user: EditorUser }) {
  const queryClient = useQueryClient();
  const queryKey = ["opening", documentId, user.id];
  const restoredToast = `restored:${documentId}`;

  // The message's button acts on this page, so it goes away with it.
  useEffect(() => () => void toast.dismiss(restoredToast), [restoredToast]);

  const discardRestored = async () => {
    if (useLiveStore.getState().people.length > 0) {
      toast.info("Other people here already have these changes. Take them out of the text instead.");
      return;
    }
    useEditorStore.getState().release();
    await clearDraft(user.id, documentId);
    await queryClient.refetchQueries({ queryKey });
  };

  const query = useQuery({
    queryKey,
    queryFn: async () => {
      const draft = await loadDraft(user.id, documentId);
      // A draft is compared with the version on the server, so memory won't do.
      const document = await queryClient.fetchQuery({
        ...documentQuery(documentId),
        ...(draft ? { staleTime: 0 } : {}),
      });
      const canEdit = can(document.role, "edit");
      const opening = decideOpening({ origin: document.origin, state: fromBase64(document.state), canEdit }, draft);

      // Reset before the editor mounts, so it never sees the last document's state.
      const images = opening.kind === "clean" ? [] : await loadDraftImages(user.id, documentId);
      useEditorStore.getState().open(document.version, { isRestored: opening.kind === "restored", images });
      if (opening.kind === "restored") {
        toast.info("Your unsaved changes from last time are back.", {
          id: restoredToast,
          duration: 12_000,
          action: { label: "Discard them", onClick: () => void discardRestored() },
        });
      }
      return { document, opening, awareness: new Awareness(opening.text) };
    },
    // Read once per visit. After that the editor holds the truth, and a refetch
    // must never replace what someone is typing.
    gcTime: 0,
    staleTime: Infinity,
    refetchOnMount: "always",
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });

  if (query.isError) {
    return (
      <AuthShell title="This document didn't open" description={errorMessage(query.error)}>
        <div className="grid gap-3">
          <Button className="h-10 w-full" onClick={() => query.refetch()}>
            Try again
          </Button>
          <Button asChild variant="ghost" className="h-10 w-full">
            <Link href="/documents">Go to my documents</Link>
          </Button>
        </div>
      </AuthShell>
    );
  }

  if (!query.data || query.isFetching) return <EditorSkeleton />;
  return (
    <DocumentEditor
      document={query.data.document}
      opening={query.data.opening}
      awareness={query.data.awareness}
      user={user}
      onReopen={() => void query.refetch()}
    />
  );
}

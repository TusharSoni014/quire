"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { api, errorMessage, type DocumentList } from "@/lib/api";
import { announceChange, documentsKey } from "@/lib/document-cache";
import { fileExtension, MAX_IMPORT_BYTES } from "@/lib/import-rules";

/** Other people's changes are looked for at most this often. Our own show at once. */
const LIST_FRESH_FOR_MS = 60_000;

export function useDocuments(initialData?: DocumentList) {
  return useQuery({
    queryKey: documentsKey,
    queryFn: api.listDocuments,
    initialData,
    staleTime: LIST_FRESH_FOR_MS,
    gcTime: Infinity,
  });
}

export function useCreateDocument() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.createDocument,
    onSuccess: ({ id }) => {
      announceChange(queryClient, { id, what: "created" });
      router.push(`/documents/${id}`);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useImportDocument() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      // Checked here too, so a wrong file fails at once instead of after an upload.
      if (!fileExtension(file.name)) throw new Error("Choose a .docx, .md or .txt file.");
      if (file.size > MAX_IMPORT_BYTES) throw new Error("Choose a file smaller than 4 MB.");
      return api.importDocument(file);
    },
    onSuccess: ({ id, skippedImages }) => {
      announceChange(queryClient, { id, what: "created" });
      if (skippedImages > 0) {
        toast.info(
          `Imported without ${skippedImages === 1 ? "1 image" : `${skippedImages} images`}. Quire keeps text and formatting only.`,
        );
      }
      router.push(`/documents/${id}`);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

export function useDeleteDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.deleteDocument,
    onSuccess: (_result, id) => announceChange(queryClient, { id, what: "deleted" }),
    onError: (error) => toast.error(errorMessage(error)),
  });
}

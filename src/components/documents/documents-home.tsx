"use client";

import { useQueryClient } from "@tanstack/react-query";
import { MoreHorizontalIcon, PlusIcon, Trash2Icon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Book } from "@/components/book";
import { DeleteDocumentDialog } from "@/components/documents/delete-document-dialog";
import { ImportButton } from "@/components/documents/import-button";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UserMenu } from "@/components/user-menu";
import {
  useCreateDocument,
  useDeleteDocument,
  useDocuments,
  useImportDocument,
} from "@/hooks/use-documents";
import { useFileDrop } from "@/hooks/use-file-drop";
import type { DocumentList, DocumentSummary, Person } from "@/lib/api";
import { clothFor } from "@/lib/cloth";
import { documentQuery } from "@/lib/document-cache";
import { displayName, formatWhen } from "@/lib/format";
import { ROLE_NAMES } from "@/lib/permissions";

export function DocumentsHome({ user, initialDocuments }: { user: Person; initialDocuments: DocumentList }) {
  const { data = initialDocuments } = useDocuments(initialDocuments);
  const createDocument = useCreateDocument();
  const importDocument = useImportDocument();
  const deleteDocument = useDeleteDocument();

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [toDelete, setToDelete] = useState<DocumentSummary | null>(null);

  const isBusy = createDocument.isPending || importDocument.isPending;
  const { isOver, dropArea } = useFileDrop(isBusy ? null : ([file]) => file && importDocument.mutate(file));

  return (
    <div className="flex min-h-dvh flex-col bg-canvas" {...dropArea}>
      <header className="mx-auto flex h-18 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
        <Link href="/" className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
          <Logo />
        </Link>
        <UserMenu user={user} />
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pt-8 pb-16 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <h1 className="font-heading text-5xl leading-none font-bold tracking-tight sm:text-6xl">Documents</h1>
          <ImportButton isPending={importDocument.isPending} onPick={(file) => importDocument.mutate(file)} />
        </div>

        <Tabs defaultValue="owned" className="mt-8">
          <TabsList className="rounded-full bg-lilac/60 group-data-horizontal/tabs:h-10">
            <TabsTrigger value="owned" className="rounded-full px-4">
              Mine <span className="tabular-nums opacity-70">{data.owned.length}</span>
            </TabsTrigger>
            <TabsTrigger value="shared" className="rounded-full px-4">
              Shared with me <span className="tabular-nums opacity-70">{data.shared.length}</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="owned" className="mt-6">
            <ul className="shelf">
              <li>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => createDocument.mutate({})}
                  data-drop={isOver || undefined}
                  className="flex aspect-3/4 w-full flex-col items-center justify-center gap-3 rounded-r-md rounded-l-sm border-2 border-dashed border-input px-4 text-center transition-colors outline-none hover:border-primary hover:bg-background focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60 data-drop:border-primary data-drop:bg-background"
                >
                  <span className="flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <PlusIcon className="size-5" />
                  </span>
                  <span className="font-heading text-base font-bold">
                    {isOver
                      ? "Drop to import"
                      : importDocument.isPending
                        ? "Importing…"
                        : createDocument.isPending
                          ? "Creating…"
                          : "New document"}
                  </span>
                </button>
                <p className="mt-3 text-sm leading-snug text-pretty text-muted-foreground">
                  Or drop a .docx, .md or .txt file here, up to 4 MB
                </p>
              </li>
              {data.owned.map((document) => (
                <ShelfItem
                  key={document.id}
                  document={document}
                  userId={user.id}
                  onDelete={() => {
                    setToDelete(document);
                    setIsDeleteOpen(true);
                  }}
                />
              ))}
            </ul>
          </TabsContent>

          <TabsContent value="shared" className="mt-6">
            {data.shared.length ? (
              <ul className="shelf">
                {data.shared.map((document) => (
                  <ShelfItem key={document.id} document={document} userId={user.id} />
                ))}
              </ul>
            ) : (
              <div className="max-w-md py-6">
                <p className="font-heading text-2xl font-bold tracking-tight">Nothing shared with you yet</p>
                <p className="mt-2 text-base leading-relaxed text-pretty text-muted-foreground">
                  When someone shares a document with {user.email}, it shows up here.
                </p>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>

      <DeleteDocumentDialog
        open={isDeleteOpen}
        title={toDelete?.title ?? ""}
        isPending={deleteDocument.isPending}
        onOpenChange={setIsDeleteOpen}
        onConfirm={() =>
          toDelete && deleteDocument.mutate(toDelete.id, { onSuccess: () => setIsDeleteOpen(false) })
        }
      />
    </div>
  );
}

function ShelfItem({
  document,
  userId,
  onDelete,
}: {
  document: DocumentSummary;
  userId: string;
  onDelete?: () => void;
}) {
  const queryClient = useQueryClient();
  // Pointing at a book is a good sign it is about to be opened. Fetching every
  // document on the shelf in advance would be a waste.
  const [isLikely, setIsLikely] = useState(false);
  const getReady = () => {
    setIsLikely(true);
    void queryClient.prefetchQuery(documentQuery(document.id));
  };

  const isOwner = document.role === "owner";
  const editor = document.lastEditedBy;
  const editedBy = !editor || editor.id === userId ? "you" : displayName(editor);

  return (
    <li className="opens-book relative min-w-0">
      <Book
        cloth={clothFor(document.id)}
        title={document.title}
        note={isOwner ? undefined : `By ${displayName(document.owner)}`}
        preview={document.preview}
      />
      <div className="mt-3 flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <Link
            href={`/documents/${document.id}`}
            prefetch={isLikely}
            onPointerEnter={getReady}
            onFocus={getReady}
            className="block truncate text-[0.9375rem] font-semibold outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-3 focus-visible:after:ring-ring/40 focus-visible:after:ring-offset-4 focus-visible:after:ring-offset-canvas"
          >
            {document.title}
          </Link>
          <p className="mt-0.5 text-sm leading-snug text-muted-foreground">
            Edited by {editedBy}{" "}
            <time dateTime={document.updatedAt} suppressHydrationWarning>
              {formatWhen(document.updatedAt)}
            </time>
          </p>
          {isOwner && document.sharedWith > 0 ? (
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
              <UsersIcon className="size-3.5" /> Shared with {document.sharedWith}
            </p>
          ) : null}
          {!isOwner ? (
            <p className="mt-0.5 text-sm font-medium">{ROLE_NAMES[document.role]}</p>
          ) : null}
        </div>
        {onDelete ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="relative z-10 -mt-1 hover:bg-lilac/60"
                aria-label={`More options for ${document.title}`}
              >
                <MoreHorizontalIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                <Trash2Icon /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </li>
  );
}

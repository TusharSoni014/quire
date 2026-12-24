"use client";

import { useQueryClient } from "@tanstack/react-query";
import type { JSONContent } from "@tiptap/core";
import { Collaboration } from "@tiptap/extension-collaboration";
import { CollaborationCaret } from "@tiptap/extension-collaboration-caret";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { EyeIcon, MessageSquareTextIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { Awareness } from "y-protocols/awareness";

import { commentOnSelection, CommentOnSelection } from "@/components/comments/comment-on-selection";
import { CommentsPanel } from "@/components/comments/comments-panel";
import { DeleteDocumentDialog } from "@/components/documents/delete-document-dialog";
import { AutosaveControl } from "@/components/editor/autosave-control";
import type { EditorUser } from "@/components/editor/document-screen";
import { HistoryDialog } from "@/components/editor/history-dialog";
import { editorExtensions } from "@/components/editor/image-view";
import { LeaveDialog } from "@/components/editor/leave-dialog";
import { LinkBox } from "@/components/editor/link-box";
import { LivePeople } from "@/components/editor/live-people";
import { LivePointers, useSendPointer } from "@/components/editor/live-pointers";
import { LiveBadge, LiveProgress } from "@/components/editor/live-status";
import { MenuBar } from "@/components/editor/menu-bar";
import { RecoveryDialog, type Recovery } from "@/components/editor/recovery-dialog";
import { SaveStatus } from "@/components/editor/save-status";
import { ShareDialog } from "@/components/editor/share-dialog";
import { TitleInput } from "@/components/editor/title-input";
import { Toolbar } from "@/components/editor/toolbar";
import { LogoMark } from "@/components/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { signOutNow, UserMenu } from "@/components/user-menu";
import { commentsKey, useComments } from "@/hooks/use-comments";
import { useDocumentSave, type Saved } from "@/hooks/use-document-save";
import { useCreateDocument, useDeleteDocument } from "@/hooks/use-documents";
import { useFileDrop } from "@/hooks/use-file-drop";
import { useFreshDocument } from "@/hooks/use-fresh-document";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { useLive } from "@/hooks/use-live";
import { api, errorMessage, type DocumentDetail } from "@/lib/api";
import { fromBase64 } from "@/lib/bytes";
import { announceChange, documentKey, forgetDocument } from "@/lib/document-cache";
import { addImageFiles, imagesCollected } from "@/lib/editor/add-images";
import { CommentMarks } from "@/lib/editor/comment-marks";
import { clearDraft, type Opening } from "@/lib/editor/draft";
import { startWriting, writeAtEnd } from "@/lib/editor/commands";
import { startLink, type LinkDraft } from "@/lib/editor/links";
import { isAtMoment, TEXT_FIELD } from "@/lib/editor/merge";
import { canSave } from "@/lib/editor/save-machine";
import { uploadImages, uploadMissingImages } from "@/lib/editor/upload-images";
import type { ExportFormat } from "@/lib/export/export-document";
import { displayName } from "@/lib/format";
import { drawCaret } from "@/lib/live/caret";
import { colourFor } from "@/lib/live/colour";
import type { LiveNotice } from "@/lib/live/notice";
import { can } from "@/lib/permissions";
import { MAX_TITLE_LENGTH } from "@/lib/validation";
import { useCommentStore } from "@/stores/comment-store";
import { useEditorStore } from "@/stores/editor-store";
import { useLiveStore } from "@/stores/live-store";

const AUTOSAVE_KEY = ["autosaveMinutes"];

export function DocumentEditor({
  document,
  opening,
  awareness,
  user,
  onReopen,
}: {
  document: DocumentDetail;
  opening: Opening;
  /** Who is in the document and where, shared with the live server. */
  awareness: Awareness;
  user: EditorUser;
  onReopen: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { text } = opening;
  const canEdit = can(document.role, "edit");
  const canComment = can(document.role, "comment");
  const canAddImages = canEdit && document.canAddImages;
  const imageInput = useRef<HTMLInputElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState(document.title);
  const [autosaveMinutes, setAutosaveMinutes] = useState(
    // This page may come from memory, from before the setting was changed.
    () => queryClient.getQueryData<number>(AUTOSAVE_KEY) ?? user.autosaveMinutes,
  );

  const save = useEditorStore((state) => state.save);
  const release = useEditorStore((state) => state.release);
  const dispatch = useEditorStore((state) => state.dispatch);

  const editor = useEditor({
    extensions: [
      ...editorExtensions(document.id, canAddImages),
      Collaboration.configure({ document: text, field: TEXT_FIELD }),
      CollaborationCaret.configure({
        provider: { awareness },
        user: { name: displayName(user), color: colourFor(user.id) },
        render: drawCaret,
      }),
      CommentMarks.configure({ onSelect: (id) => useCommentStore.getState().select(id) }),
      Placeholder.configure({ placeholder: "Start writing…" }),
    ],
    editable: canEdit,
    onCreate: ({ editor }) => {
      if (canEdit) startWriting(editor);
    },
    immediatelyRender: false,
    editorProps: {
      attributes: { class: "quire-page", "aria-label": "Document text", role: "textbox", "aria-multiline": "true" },
    },
  });
  const { isOver, dropArea } = useFileDrop(
    editor && canAddImages ? (files) => void addImageFiles(editor, files) : null,
  );

  const check = useFreshDocument({
    document,
    text,
    onFresh: (latest) => setTitle(latest.title),
    onReopen,
  });
  const onNotice = useCallback(
    (notice: LiveNotice) => {
      switch (notice.what) {
        case "saved": {
          let isAll = false;
          try {
            isAll = isAtMoment(text, fromBase64(notice.moment));
          } catch {
            // Not a mark this page can read, so the server is asked below.
          }
          const wasSaved = useEditorStore.getState().save.status === "saved";
          dispatch({ type: "savedElsewhere", version: notice.version, at: Date.now(), isAll });
          forgetDocument(queryClient, document.id);
          if (!isAll && wasSaved) void check();
          break;
        }
        case "commented":
          void queryClient.invalidateQueries({ queryKey: commentsKey(document.id) });
          break;
        case "image":
          useEditorStore.getState().imageArrived(notice.imageId);
          break;
        case "renamed":
        case "access":
          void check();
      }
    },
    [check, dispatch, document.id, queryClient, text],
  );
  const { send } = useLive({
    documentId: document.id,
    origin: document.origin,
    text,
    awareness,
    onNotice,
    onMoved: check,
  });
  useSendPointer(sheet, editor, text, send);
  const comments = useComments(document.id, send);
  const openComments = comments.threads.data?.filter((thread) => !thread.resolvedAt).length ?? 0;
  const areCommentsOpen = useCommentStore((state) => state.isOpen);

  // While others are here, pictures don't wait for the next save to reach them.
  const isShared = useLiveStore((state) => state.people.length > 0);
  const hasNewImages = useEditorStore((state) =>
    Object.values(state.images).some((image) => image.status === "local"),
  );
  useEffect(() => {
    if (!editor || !canAddImages || !isShared || !hasNewImages) return;
    // A picture that fails says so itself, and the next save tries it again.
    uploadImages(document.id, editor.getJSON()).catch(() => null);
  }, [canAddImages, document.id, editor, hasNewImages, isShared]);
  useEffect(
    () =>
      useEditorStore.subscribe(({ images }, before) => {
        if (images === before.images) return;
        for (const [imageId, image] of Object.entries(images)) {
          const isNew = image.status === "stored" && before.images[imageId]?.status !== "stored";
          if (isNew) send({ what: "image", imageId });
        }
      }),
    [send],
  );

  const onSaved = useCallback(
    ({ version, state, moment }: Saved) => {
      announceChange(
        queryClient,
        { id: document.id, what: "saved" },
        { version, state, updatedAt: new Date().toISOString(), lastEditedBy: user },
      );
      send({ what: "saved", version, moment });
    },
    [document.id, queryClient, send, user],
  );
  const { saveNow } = useDocumentSave({
    editor,
    text,
    origin: document.origin,
    documentId: document.id,
    userId: user.id,
    autosaveMinutes,
    onSaved,
  });
  const goHome = useCallback(() => router.push("/documents"), [router]);
  const guard = useLeaveGuard({ onBack: goHome });

  const changeAutosave = (minutes: number) => {
    setAutosaveMinutes(minutes);
    queryClient.setQueryDefaults(AUTOSAVE_KEY, { gcTime: Infinity });
    queryClient.setQueryData(AUTOSAVE_KEY, minutes);
  };

  const createDocument = useCreateDocument();
  const deleteDocument = useDeleteDocument();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [linkDraft, setLinkDraft] = useState<LinkDraft | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  const restore = async (content: JSONContent) => {
    // What is here now is saved first, so it stays in the history too.
    if (canSave(useEditorStore.getState().save) && !(await saveNow())) {
      toast.error("Your latest changes couldn't be saved, so nothing was restored. Try again.");
      return;
    }
    editor?.commands.setContent(content);
    if (await saveNow()) toast.success("The older version is back.");
  };

  const exportAs = async (format: ExportFormat) => {
    if (!editor) return;
    try {
      await imagesCollected();
      const { exportDocument } = await import("@/lib/export/export-document");
      const { missingImages } = await exportDocument(format, {
        documentId: document.id,
        title,
        content: editor.getJSON(),
      });
      if (missingImages > 0) {
        toast.info(`${missingImages === 1 ? "1 image" : `${missingImages} images`} couldn't be read, so the file is without.`);
      }
    } catch (error) {
      console.error(error);
      toast.error("The file couldn't be made. Try again.");
    }
  };

  // Conflicts and lost access open the recovery dialog when they happen. It can
  // be closed and opened again from the status line.
  const [recovery, setRecovery] = useState<Recovery | null>(
    opening.kind === "outdated" ? { kind: "outdatedDraft", editedAt: opening.draft.editedAt } : null,
  );
  const [isRecoveryOpen, setIsRecoveryOpen] = useState(opening.kind === "outdated");
  const [isRecovering, setIsRecovering] = useState(false);
  const [handledSave, setHandledSave] = useState(save);
  if (save !== handledSave) {
    setHandledSave(save);
    if (save.status === "conflict") {
      setRecovery({ kind: "conflict", editedBy: save.remote.editedBy, editedAt: save.remote.editedAt });
      setIsRecoveryOpen(true);
    } else if (save.status === "locked") {
      setRecovery({ kind: "locked", message: save.message });
      setIsRecoveryOpen(true);
    }
  }

  const recover = async (action: () => Promise<void>) => {
    setIsRecovering(true);
    try {
      await action();
      setIsRecoveryOpen(false);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setIsRecovering(false);
    }
  };

  const keepCopy = () =>
    recover(async () => {
      await imagesCollected();
      const content =
        recovery?.kind === "outdatedDraft" && opening.kind === "outdated"
          ? opening.draft.content
          : editor?.getJSON();
      const copyTitle = `${title.slice(0, MAX_TITLE_LENGTH - 10)} (my copy)`;
      const { id, missingImages } = await api.createDocument({
        title: copyTitle,
        content,
        copyImagesFrom: document.id,
      });
      try {
        const lost = await uploadMissingImages(id, missingImages);
        if (lost > 0) toast.info(`${lost === 1 ? "1 image" : `${lost} images`} couldn't be copied.`);
      } catch (error) {
        // Without its pictures the copy is not finished, so the original stays the safe place.
        await api.deleteDocument(id).catch(() => null);
        throw error;
      }
      announceChange(queryClient, { id, what: "created" });
      // The work is safe in the copy, so this page has nothing left to protect.
      release();
      await clearDraft(user.id, document.id);
      router.push(`/documents/${id}`);
    });

  const discardMine = () =>
    recover(async () => {
      if (recovery?.kind === "locked") {
        guard.proceedWith(goHome);
        return;
      }
      if (recovery?.kind === "conflict") {
        release();
        await clearDraft(user.id, document.id);
        queryClient.removeQueries({ queryKey: documentKey(document.id) });
        onReopen();
        return;
      }
      await clearDraft(user.id, document.id);
    });

  if (!editor) return null;

  const editLink = () => {
    const draft = startLink(editor);
    if (draft) setLinkDraft(draft);
    else toast.info("Links go on text. Click in some text first.");
  };

  return (
    <div className="flex h-dvh flex-col bg-canvas" {...dropArea}>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-3 pb-2.5 sm:px-5 lg:flex-nowrap">
          <Link
            href="/documents"
            aria-label="Back to documents"
            className="shrink-0 rounded-md p-1 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40"
            onNavigate={(event) => {
              event.preventDefault();
              guard.leave(goHome);
            }}
          >
            <LogoMark className="size-8" />
          </Link>
          <div className="min-w-0 flex-1 basis-40">
            <TitleInput
              documentId={document.id}
              title={title}
              canRename={can(document.role, "rename")}
              inputRef={titleInput}
              onRenamed={(next) => {
                setTitle(next);
                send({ what: "renamed" });
              }}
            />
            <MenuBar
              editor={editor}
              canEdit={canEdit}
              canDelete={can(document.role, "delete")}
              sourceFileUrl={document.hasSourceFile ? `/api/documents/${document.id}/source` : null}
              onNew={() => guard.leave(() => createDocument.mutate({}))}
              onSave={() => void saveNow()}
              onLink={editLink}
              onAddImage={canAddImages ? () => imageInput.current?.click() : null}
              onRename={() => {
                titleInput.current?.focus();
                titleInput.current?.select();
              }}
              onComment={() => commentOnSelection(editor)}
              onHistory={() => setIsHistoryOpen(true)}
              onExport={(format) => void exportAs(format)}
              onDelete={() => setIsDeleteOpen(true)}
            />
          </div>

          {/* Beside the title on a small screen, at the far end on a wide one. */}
          <div className="lg:order-last">
            <UserMenu user={user} onSignOut={() => guard.leave(() => void signOutNow())} />
          </div>

          {/* What is going on, then what you can do. Without room for both, the buttons move down together. */}
          <div className="flex basis-full flex-wrap items-center gap-2 sm:gap-2.5 lg:shrink-0 lg:basis-auto lg:flex-nowrap">
            <div className="flex flex-auto items-center gap-2 sm:gap-2.5">
              <LiveBadge />
              <LivePeople editor={editor} awareness={awareness} userId={user.id} />
              {canEdit ? (
                <SaveStatus onReview={() => setIsRecoveryOpen(true)} />
              ) : (
                <Badge variant="outline" className="h-8 rounded-full px-3 text-sm font-normal">
                  {canComment ? <MessageSquareTextIcon /> : <EyeIcon />} {canComment ? "Can comment" : "View only"}
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2.5">
              {canEdit ? (
                <>
                  <AutosaveControl minutes={autosaveMinutes} onChange={changeAutosave} />
                  <Button variant="outline" disabled={!canSave(save)} onClick={() => void saveNow()}>
                    Save
                  </Button>
                </>
              ) : null}
              <Button
                variant="outline"
                aria-expanded={areCommentsOpen}
                aria-label={openComments > 0 ? `Comments, ${openComments} open` : "Comments"}
                title="Comments"
                onClick={() => useCommentStore.getState().setOpen(!areCommentsOpen)}
              >
                <MessageSquareTextIcon /> {openComments > 0 ? openComments : null}
              </Button>
              <ShareDialog
                documentId={document.id}
                title={title}
                owner={document.owner}
                userId={user.id}
                canShare={can(document.role, "share")}
              />
            </div>
          </div>
      </header>

      {canEdit ? (
        <Toolbar editor={editor} onLink={editLink} onAddImage={canAddImages ? () => imageInput.current?.click() : null} />
      ) : null}
      <input
        ref={imageInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // Cleared so that choosing the same file again counts as a change.
          event.target.value = "";
          void addImageFiles(editor, files);
        }}
      />

      <div className="flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 overflow-y-auto px-3 pt-4 pb-10 sm:px-6">
          <LiveProgress />
          <div
            ref={sheet}
            data-sheet=""
            data-drop={isOver || undefined}
            className="group/page relative mx-auto flex min-h-[1056px] w-full max-w-[840px] cursor-text flex-col rounded-lg border-2 border-transparent bg-background bg-clip-padding px-6 py-10 transition-colors data-drop:border-primary sm:px-20 sm:py-18"
            onClick={(event) => {
              // A click on the empty part of the page still starts writing.
              if (event.target === event.currentTarget && canEdit) writeAtEnd(editor);
            }}
            onKeyDown={(event) => {
              if (!canEdit || event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || event.shiftKey) return;
              event.preventDefault();
              if (!linkDraft) editLink();
            }}
          >
            {isOver ? (
              <p className="pointer-events-none sticky top-0 z-10 -mb-9 w-fit self-center rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
                Drop to add to this page
              </p>
            ) : null}
            <EditorContent editor={editor} />
            {canEdit ? (
              <LinkBox editor={editor} draft={linkDraft} onEdit={editLink} onClose={() => setLinkDraft(null)} />
            ) : null}
            {canComment ? <CommentOnSelection editor={editor} /> : null}
            <LivePointers editor={editor} />
          </div>
        </main>
        <CommentsPanel
          editor={editor}
          comments={comments}
          userId={user.id}
          canComment={canComment}
          canModerate={can(document.role, "moderate")}
        />
      </div>

      <LeaveDialog open={guard.isAsking} onStay={guard.stay} onLeave={guard.proceed} onSave={saveNow} />
      <RecoveryDialog
        open={isRecoveryOpen}
        recovery={recovery}
        isBusy={isRecovering}
        onOpenChange={(open) => {
          // An old draft needs an answer first: typing would overwrite it.
          if (open || recovery?.kind !== "outdatedDraft") setIsRecoveryOpen(open);
        }}
        onKeepCopy={keepCopy}
        onDiscard={discardMine}
      />
      {canEdit ? (
        <HistoryDialog
          documentId={document.id}
          open={isHistoryOpen}
          onOpenChange={setIsHistoryOpen}
          onRestore={restore}
        />
      ) : null}
      <DeleteDocumentDialog
        open={isDeleteOpen}
        title={title}
        isPending={deleteDocument.isPending}
        onOpenChange={setIsDeleteOpen}
        onConfirm={() =>
          deleteDocument.mutate(document.id, {
            onSuccess: async () => {
              release();
              await clearDraft(user.id, document.id);
              router.replace("/documents");
            },
          })
        }
      />
    </div>
  );
}

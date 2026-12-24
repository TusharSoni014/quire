"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import { XIcon } from "lucide-react";
import { useEffect, useRef } from "react";

import { CommentForm } from "@/components/comments/comment-form";
import { CommentThread } from "@/components/comments/comment-thread";
import { Button } from "@/components/ui/button";
import type { Comments } from "@/hooks/use-comments";
import { errorMessage, type CommentThread as Thread } from "@/lib/api";
import { commentPlaces, showCommentMarks } from "@/lib/editor/comment-marks";
import { scrollToPosition } from "@/lib/editor/scroll";
import { useCommentStore } from "@/stores/comment-store";

const DRAFT = "draft";

/**
 * Notes in the margin. The panel is always here and only slides out of sight, so
 * its contents never disappear while it is still moving.
 */
export function CommentsPanel({
  editor,
  comments,
  userId,
  canComment,
  canModerate,
}: {
  editor: Editor;
  comments: Comments;
  userId: string;
  canComment: boolean;
  canModerate: boolean;
}) {
  const { isOpen, activeId, draft, setOpen, select, endDraft, reset } = useCommentStore();
  const { threads } = comments;
  useEffect(() => reset, [reset]);

  const open = threads.data?.filter((thread) => !thread.resolvedAt) ?? [];
  const resolved = threads.data?.filter((thread) => thread.resolvedAt) ?? [];

  // Someone may resolve the comment you are looking at. Then its colour goes too.
  const wasOpen = useRef<string[]>([]);
  useEffect(() => {
    const nowOpen = (threads.data ?? []).filter((thread) => !thread.resolvedAt).map(({ id }) => id);
    const { activeId } = useCommentStore.getState();
    if (activeId && wasOpen.current.includes(activeId) && !nowOpen.includes(activeId)) select(null);
    wasOpen.current = nowOpen;
  }, [select, threads.data]);

  // Only open comments colour the text, and a resolved one while it is looked at.
  useEffect(() => {
    const shown = (threads.data ?? []).filter((thread) => !thread.resolvedAt || thread.id === activeId);
    const marks = shown.map(({ id, quote, anchor }) => ({ id, quote, anchor }));
    showCommentMarks(
      editor,
      draft ? [...marks, { id: DRAFT, ...draft }] : marks,
      draft ? DRAFT : activeId,
    );
  }, [activeId, draft, editor, threads.data]);

  // In the order of the text, like notes in a margin.
  const order = useEditorState({
    editor,
    selector: ({ editor }) =>
      [...commentPlaces(editor.state)].sort((a, b) => a.from - b.from).map(({ id }) => id),
  });
  const placeOf = (thread: Thread) => {
    const index = order.indexOf(thread.id);
    return index === -1 ? order.length : index;
  };
  open.sort((a, b) => placeOf(a) - placeOf(b));

  const goTo = (thread: Thread) => {
    select(thread.id);
    const place = commentPlaces(editor.state).find(({ id }) => id === thread.id);
    if (place) scrollToPosition(editor, place.from);
  };
  const list = (items: Thread[]) => (
    <ul className="grid gap-3">
      {items.map((thread) => (
        <CommentThread
          key={thread.id}
          thread={thread}
          comments={comments}
          userId={userId}
          canComment={canComment}
          canModerate={canModerate}
          isActive={thread.id === activeId}
          isInText={order.includes(thread.id)}
          onSelect={() => goTo(thread)}
        />
      ))}
    </ul>
  );

  return (
    <aside
      aria-label="Comments"
      inert={!isOpen}
      data-open={isOpen}
      className="group/panel fixed inset-y-0 right-0 z-30 w-full max-w-[22rem] max-[30rem]:max-w-none translate-x-full overflow-hidden transition-[translate,width] duration-200 ease-out data-[open=true]:translate-x-0 lg:static lg:w-0 lg:max-w-none lg:translate-x-0 lg:data-[open=true]:w-[21rem]"
    >
      <div className="flex h-full w-full flex-col border-l bg-canvas lg:w-[21rem]">
        <header className="flex items-center justify-between px-4 py-3">
          <h2 className="font-heading text-lg font-bold">Comments</h2>
          <Button variant="ghost" size="icon" aria-label="Close comments" onClick={() => setOpen(false)}>
            <XIcon />
          </Button>
        </header>
        <div className="grid flex-1 content-start gap-3 overflow-y-auto px-4 pt-1 pb-6">
          {draft ? (
            <div className="grid gap-3 rounded-lg border border-primary bg-background p-3.5">
              <p className="line-clamp-3 border-l-3 border-marigold pl-2.5 font-page text-sm text-muted-foreground">
                {draft.quote}
              </p>
              <CommentForm
                key={draft.quote}
                label="Write a comment"
                action="Comment"
                autoFocus
                onCancel={endDraft}
                onSend={async (body) => {
                  const { id } = await comments.add.mutateAsync({ body, ...draft });
                  endDraft();
                  select(id);
                }}
              />
            </div>
          ) : null}

          {threads.isPending ? <p className="text-sm text-muted-foreground">Loading comments…</p> : null}
          {threads.isError ? (
            <p className="text-sm text-destructive">{errorMessage(threads.error)}</p>
          ) : null}
          {threads.isSuccess && open.length === 0 && !draft ? (
            <p className="text-sm text-muted-foreground">
              {canComment
                ? "Select some text on the page, then press the button beside it to start a comment."
                : "There are no open comments here."}
            </p>
          ) : null}
          {list(open)}

          {resolved.length > 0 ? (
            <details className="mt-2">
              <summary className="w-fit cursor-pointer rounded-sm text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
                Resolved ({resolved.length})
              </summary>
              <div className="mt-3">{list(resolved)}</div>
            </details>
          ) : null}
        </div>
      </div>
    </aside>
  );
}

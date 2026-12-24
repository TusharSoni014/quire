"use client";

import { CheckIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { CommentForm } from "@/components/comments/comment-form";
import { PersonAvatar } from "@/components/person-avatar";
import { Button } from "@/components/ui/button";
import type { Comments } from "@/hooks/use-comments";
import type { CommentReply, CommentThread as Thread } from "@/lib/api";
import { displayName, formatWhen } from "@/lib/format";
import { cn } from "@/lib/utils";

export function CommentThread({
  thread,
  comments,
  userId,
  canComment,
  canModerate,
  isActive,
  isInText,
  onSelect,
}: {
  thread: Thread;
  comments: Comments;
  userId: string;
  canComment: boolean;
  canModerate: boolean;
  isActive: boolean;
  /** False when the text it was about has been deleted. */
  isInText: boolean;
  onSelect: () => void;
}) {
  const card = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (isActive) card.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [isActive]);

  const entry = (comment: CommentReply, isFirst: boolean) => (
    <Entry
      key={comment.id}
      comment={comment}
      canDelete={canModerate || (canComment && comment.author.id === userId)}
      question={isFirst && thread.replies.length > 0 ? "Delete this and its replies?" : "Delete this comment?"}
      isDeleting={comments.remove.isPending && comments.remove.variables === comment.id}
      onDelete={() => comments.remove.mutate(comment.id)}
    />
  );

  return (
    <li
      ref={card}
      className={cn(
        "grid scroll-my-3 gap-3 rounded-lg border bg-background p-3.5 transition-colors",
        isActive ? "border-primary" : "hover:border-input",
      )}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={onSelect}
          disabled={!isInText}
          className="min-w-0 flex-1 rounded-sm text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <span className="line-clamp-2 border-l-3 border-marigold pl-2.5 font-page text-sm text-muted-foreground">
            {thread.quote}
          </span>
          {isInText || thread.resolvedAt ? null : (
            <span className="mt-1 block pl-3 text-xs text-muted-foreground">This text was removed</span>
          )}
        </button>
        {canComment ? (
          <Button
            variant="ghost"
            size="icon"
            className="-mt-1 -mr-1.5 shrink-0"
            aria-label={thread.resolvedAt ? "Open again" : "Mark as resolved"}
            title={thread.resolvedAt ? "Open again" : "Mark as resolved"}
            disabled={comments.resolve.isPending}
            onClick={() => comments.resolve.mutate({ id: thread.id, resolved: !thread.resolvedAt })}
          >
            {thread.resolvedAt ? <RotateCcwIcon /> : <CheckIcon />}
          </Button>
        ) : null}
      </div>

      {entry(thread, true)}
      {thread.replies.map((reply) => entry(reply, false))}
      {thread.resolvedAt ? (
        <p className="text-xs text-muted-foreground">
          Resolved {thread.resolvedBy ? `by ${displayName(thread.resolvedBy)} ` : ""}
          {formatWhen(thread.resolvedAt)}
        </p>
      ) : canComment ? (
        <CommentForm
          label="Reply"
          action="Reply"
          onSend={(body) => comments.add.mutateAsync({ body, parentId: thread.id })}
        />
      ) : null}
    </li>
  );
}

function Entry({
  comment,
  canDelete,
  question,
  isDeleting,
  onDelete,
}: {
  comment: CommentReply;
  canDelete: boolean;
  question: string;
  isDeleting: boolean;
  onDelete: () => void;
}) {
  const [isAsking, setIsAsking] = useState(false);

  return (
    <article className="group/entry grid gap-1.5">
      <header className="flex items-center gap-2">
        <PersonAvatar person={comment.author} />
        <span className="min-w-0 flex-1 text-sm leading-tight">
          <span className="block truncate font-medium">{displayName(comment.author)}</span>
          <time dateTime={comment.createdAt} className="block text-xs text-muted-foreground">
            {formatWhen(comment.createdAt)}
          </time>
        </span>
        {canDelete && !isAsking ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Delete comment"
            title="Delete comment"
            className="-mr-1.5 text-muted-foreground"
            onClick={() => setIsAsking(true)}
          >
            <Trash2Icon />
          </Button>
        ) : null}
      </header>
      <p className="text-sm whitespace-pre-wrap wrap-anywhere">{comment.body}</p>
      {isAsking ? (
        <div className="flex flex-wrap items-center justify-end gap-2 rounded-md bg-muted p-2">
          <span className="mr-auto text-sm">{question}</span>
          <Button variant="ghost" onClick={() => setIsAsking(false)}>
            Keep
          </Button>
          <Button variant="destructive" disabled={isDeleting} onClick={onDelete}>
            Delete
          </Button>
        </div>
      ) : null}
    </article>
  );
}

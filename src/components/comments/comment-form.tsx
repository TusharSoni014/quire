"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/api";
import { MAX_COMMENT_LENGTH } from "@/lib/validation";

/** Where a comment or an answer is written. The words stay if sending fails. */
export function CommentForm({
  label,
  action,
  autoFocus = false,
  onSend,
  onCancel,
}: {
  label: string;
  action: string;
  autoFocus?: boolean;
  onSend: (body: string) => Promise<unknown>;
  onCancel?: () => void;
}) {
  const [body, setBody] = useState("");
  const [sending, setSending] = useState<
    { status: "writing" } | { status: "sending" } | { status: "failed"; message: string }
  >({ status: "writing" });
  const isReady = body.trim() !== "" && sending.status !== "sending";

  const send = async () => {
    if (!isReady) return;
    setSending({ status: "sending" });
    try {
      await onSend(body.trim());
      setBody("");
      setSending({ status: "writing" });
    } catch (error) {
      setSending({ status: "failed", message: errorMessage(error) });
    }
  };

  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <Textarea
        value={body}
        rows={1}
        autoFocus={autoFocus}
        maxLength={MAX_COMMENT_LENGTH}
        aria-label={label}
        placeholder={label}
        disabled={sending.status === "sending"}
        className={onCancel ? undefined : "min-h-9"}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            void send();
          }
          if (event.key === "Escape") onCancel?.();
        }}
      />
      {sending.status === "failed" ? (
        <p role="alert" className="text-sm text-destructive">
          {sending.message}
        </p>
      ) : null}
      {onCancel || body ? (
        <div className="flex justify-end gap-2">
          {onCancel ? (
            <Button type="button" variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          ) : null}
          <Button type="submit" disabled={!isReady}>
            {sending.status === "sending" ? "Sending…" : action}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

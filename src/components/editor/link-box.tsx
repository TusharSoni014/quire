"use client";

import { posToDOMRect } from "@tiptap/core";
import { useEditorState, type Editor } from "@tiptap/react";
import { ExternalLinkIcon, PencilIcon, UnlinkIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { applyLink, linkAtCaret, removeLink, toHref, type LinkDraft } from "@/lib/editor/links";

type Panel = { status: "viewing"; href: string } | ({ status: "editing" } & LinkDraft);

const isSame = (a: Panel, b: Panel | null) =>
  a.status === b?.status &&
  a.href === b.href &&
  (a.status === "viewing" || b.status === "viewing" || a.needsText === b.needsText);

/**
 * The box under a link. With the caret in a link it shows the address, and with
 * a draft it asks for one. The text it works on is always the editor's own
 * selection, which stays right while other people type.
 */
export function LinkBox({
  editor,
  draft,
  onEdit,
  onClose,
}: {
  editor: Editor;
  draft: LinkDraft | null;
  onEdit: () => void;
  onClose: () => void;
}) {
  const { link, from, to } = useEditorState({
    editor,
    selector: ({ editor }) => {
      const { selection } = editor.state;
      const near = selection.empty && editor.isFocused ? linkAtCaret(editor.state) : null;
      // Only from the inside: right after a link, someone is probably still typing.
      const inside = near && near.from < selection.from && selection.from < near.to ? near : null;
      return { link: inside, from: inside?.from ?? selection.from, to: inside?.to ?? selection.to };
    },
  });

  // Escape hides the address until the caret has left the link.
  const [hiddenAt, setHiddenAt] = useState<number | null>(null);
  if (hiddenAt !== null && hiddenAt !== link?.from) setHiddenAt(null);

  let panel: Panel | null = null;
  if (draft) panel = { status: "editing", ...draft };
  else if (link && hiddenAt !== link.from) panel = { status: "viewing", href: link.href };

  // Kept after closing, so the box is not empty while it fades out.
  const [shown, setShown] = useState<Panel | null>(null);
  if (panel && !isSame(panel, shown)) setShown(panel);

  const anchor = useMemo(
    () => ({
      current: {
        contextElement: editor.view.dom,
        getBoundingClientRect: () => posToDOMRect(editor.view, from, to),
      },
    }),
    [editor, from, to],
  );

  const close = () => {
    onClose();
    editor.commands.focus(null, { scrollIntoView: false });
  };

  return (
    <Popover open={panel !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent
        align="start"
        sideOffset={8}
        collisionPadding={12}
        hideWhenDetached
        aria-label="Link"
        className={shown?.status === "viewing" ? "w-auto max-w-[min(26rem,calc(100vw-1.5rem))] p-1.5" : "w-80 max-w-[calc(100vw-1.5rem)] p-3"}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          if (draft) close();
          else setHiddenAt(link?.from ?? null);
        }}
      >
        {shown?.status === "viewing" ? (
          <LinkAddress href={shown.href} onEdit={onEdit} onRemove={() => removeLink(editor)} />
        ) : shown ? (
          <LinkForm
            draft={shown}
            onRemove={() => {
              removeLink(editor);
              onClose();
            }}
            onApply={(href, text) => {
              applyLink(editor, href, text);
              onClose();
            }}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function LinkAddress({ href, onEdit, onRemove }: { href: string; onEdit: () => void; onRemove: () => void }) {
  // An imported file can hold an address that leads nowhere from here.
  const target = toHref(href);
  return (
    // Pressing a button must not take the caret out of the link, or the box would close first.
    <div className="flex items-center gap-1" onMouseDown={(event) => event.preventDefault()}>
      {target ? (
        <Button variant="ghost" asChild className="min-w-0 shrink justify-start font-normal text-primary">
          <a href={target} target="_blank" rel="noopener noreferrer" title={href}>
            <ExternalLinkIcon />
            <span className="truncate">{href.replace(/^(https?:\/\/|mailto:|tel:)/i, "")}</span>
          </a>
        </Button>
      ) : (
        <span className="min-w-0 truncate px-2.5 text-muted-foreground">{href}</span>
      )}
      <Button variant="ghost" size="icon" aria-label="Change link" title="Change link" onClick={onEdit}>
        <PencilIcon />
      </Button>
      <Button variant="ghost" size="icon" aria-label="Remove link" title="Remove link" onClick={onRemove}>
        <UnlinkIcon />
      </Button>
    </div>
  );
}

const focusField = (field: HTMLInputElement | null) => {
  field?.focus({ preventScroll: true });
  field?.select();
};

function LinkForm({
  draft,
  onApply,
  onRemove,
}: {
  draft: LinkDraft;
  onApply: (href: string, text: string) => void;
  onRemove: () => void;
}) {
  const [address, setAddress] = useState(draft.href);
  const [text, setText] = useState("");
  const [isRefused, setIsRefused] = useState(false);

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        // The form sits inside the page of text in React's eyes, though not on screen.
        event.stopPropagation();
        const href = toHref(address);
        if (href) onApply(href, text.trim() || address.trim());
        else setIsRefused(true);
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="link-address">Link</Label>
        <Input
          id="link-address"
          ref={focusField}
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          maxLength={2000}
          placeholder="example.com"
          value={address}
          aria-invalid={isRefused}
          aria-describedby={isRefused ? "link-problem" : undefined}
          onChange={(event) => {
            setAddress(event.target.value);
            setIsRefused(false);
          }}
        />
        {isRefused ? (
          <p id="link-problem" role="alert" className="text-destructive">
            Type a web address like example.com, or an email address.
          </p>
        ) : null}
      </div>
      {draft.needsText ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="link-text">Text to show</Label>
          <Input
            id="link-text"
            autoComplete="off"
            maxLength={500}
            placeholder="Same as the link"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </div>
      ) : null}
      <div className="flex justify-end gap-2">
        {draft.href ? (
          <Button type="button" variant="ghost" onClick={onRemove}>
            Remove link
          </Button>
        ) : null}
        <Button type="submit">{draft.href ? "Save link" : "Add link"}</Button>
      </div>
    </form>
  );
}

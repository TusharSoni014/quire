"use client";

import type { Editor } from "@tiptap/react";
import { useRef } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HOVER_MENU_MOTION, useHoverMenu } from "@/hooks/use-hover-menu";
import { setTextStyle, TEXT_STYLES } from "@/lib/editor/commands";
import type { ExportFormat } from "@/lib/export/export-document";
import { cn } from "@/lib/utils";

type MenuName = "File" | "Edit" | "Insert" | "Format";
type Item = { label: string; keys?: string; danger?: boolean; onSelect: () => void } | "separator";

/** The familiar File / Edit / Insert / Format row. Resting the mouse on one opens it. */
export function MenuBar({
  editor,
  canEdit,
  canDelete,
  sourceFileUrl,
  onNew,
  onSave,
  onLink,
  onAddImage,
  onComment,
  onRename,
  onHistory,
  onExport,
  onDelete,
}: {
  editor: Editor;
  canEdit: boolean;
  canDelete: boolean;
  sourceFileUrl: string | null;
  onNew: () => void;
  onSave: () => void;
  onLink: () => void;
  /** Null when images can't be stored. */
  onAddImage: (() => void) | null;
  onComment: () => void;
  onRename: () => void;
  onHistory: () => void;
  onExport: (format: ExportFormat) => void;
  onDelete: () => void;
}) {
  const run = () => editor.chain().focus();
  const menu = useHoverMenu<MenuName>();

  const file: Item[] = [
    { label: "New document", onSelect: onNew },
    ...(canEdit
      ? ([
          { label: "Save now", keys: "Ctrl+S", onSelect: onSave },
          { label: "Rename", onSelect: onRename },
          { label: "Version history", onSelect: onHistory },
        ] satisfies Item[])
      : []),
    "separator",
    { label: "Export as PDF", onSelect: () => onExport("pdf") },
    { label: "Export as Word (.docx)", onSelect: () => onExport("word") },
    { label: "Export as Markdown (.md)", onSelect: () => onExport("markdown") },
    ...(sourceFileUrl
      ? ([
          { label: "Download original file", onSelect: () => window.location.assign(sourceFileUrl) },
        ] satisfies Item[])
      : []),
    ...(canDelete
      ? (["separator", { label: "Delete document", danger: true, onSelect: onDelete }] satisfies Item[])
      : []),
  ];

  const edit: Item[] = [
    { label: "Undo", keys: "Ctrl+Z", onSelect: () => run().undo().run() },
    { label: "Redo", keys: "Ctrl+Y", onSelect: () => run().redo().run() },
    "separator",
    { label: "Select all", keys: "Ctrl+A", onSelect: () => run().selectAll().run() },
  ];

  const insert: Item[] = [
    { label: "Link", keys: "Ctrl+K", onSelect: onLink },
    ...(onAddImage ? ([{ label: "Image", onSelect: onAddImage }] satisfies Item[]) : []),
    { label: "Comment", onSelect: onComment },
    { label: "Quote", keys: "Ctrl+Shift+B", onSelect: () => run().toggleBlockquote().run() },
    { label: "Divider line", onSelect: () => run().setHorizontalRule().run() },
  ];

  const format: Item[] = [
    { label: "Bold", keys: "Ctrl+B", onSelect: () => run().toggleBold().run() },
    { label: "Italic", keys: "Ctrl+I", onSelect: () => run().toggleItalic().run() },
    { label: "Underline", keys: "Ctrl+U", onSelect: () => run().toggleUnderline().run() },
    "separator",
    ...TEXT_STYLES.map((style) => ({
      label: style.name,
      onSelect: () => setTextStyle(editor, style.level),
    })),
    "separator",
    { label: "Bulleted list", onSelect: () => run().toggleBulletList().run() },
    { label: "Numbered list", onSelect: () => run().toggleOrderedList().run() },
    "separator",
    { label: "Clear formatting", onSelect: () => run().unsetAllMarks().clearNodes().run() },
  ];

  return (
    <nav aria-label="Document menus" className="-ml-2 flex">
      <Menu label="File" items={file} menu={menu} />
      {canEdit ? (
        <>
          <Menu label="Edit" items={edit} menu={menu} />
          <Menu label="Insert" items={insert} menu={menu} />
          <Menu label="Format" items={format} menu={menu} />
        </>
      ) : null}
    </nav>
  );
}

function Menu({
  label,
  items,
  menu,
}: {
  label: MenuName;
  items: Item[];
  menu: ReturnType<typeof useHoverMenu<MenuName>>;
}) {
  // An open menu holds the keyboard focus, so a chosen action waits until the
  // menu has closed. Otherwise Rename could not move focus to the title.
  const chosen = useRef<(() => void) | null>(null);
  const content = menu.content();

  return (
    <DropdownMenu {...menu.root(label)}>
      <DropdownMenuTrigger
        {...menu.trigger(label)}
        className="rounded-md px-2 py-0.5 text-sm text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 data-[state=open]:bg-accent data-[state=open]:text-foreground"
      >
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className={cn("w-60", HOVER_MENU_MOTION)}
        {...content}
        onCloseAutoFocus={(event) => {
          if (!chosen.current) {
            content.onCloseAutoFocus(event);
            return;
          }
          event.preventDefault();
          chosen.current();
          chosen.current = null;
        }}
      >
        {items.map((item, index) =>
          item === "separator" ? (
            <DropdownMenuSeparator key={index} />
          ) : (
            <DropdownMenuItem
              key={item.label}
              variant={item.danger ? "destructive" : "default"}
              onSelect={() => {
                chosen.current = item.onSelect;
              }}
            >
              {item.label}
              {item.keys ? <DropdownMenuShortcut>{item.keys}</DropdownMenuShortcut> : null}
            </DropdownMenuItem>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

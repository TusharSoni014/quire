"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import {
  BoldIcon,
  ChevronDownIcon,
  ImagePlusIcon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  QuoteIcon,
  RedoIcon,
  RemoveFormattingIcon,
  StrikethroughIcon,
  UnderlineIcon,
  UndoIcon,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { HOVER_MENU_MOTION, useHoverMenu } from "@/hooks/use-hover-menu";
import { setTextStyle, TEXT_STYLES, type TextStyle } from "@/lib/editor/commands";
import { canLink } from "@/lib/editor/links";
import { cn } from "@/lib/utils";

export function Toolbar({
  editor,
  onLink,
  onAddImage,
}: {
  editor: Editor;
  onLink: () => void;
  /** Null when images can't be stored. */
  onAddImage: (() => void) | null;
}) {
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      canUndo: editor.can().undo(),
      canRedo: editor.can().redo(),
      style: (([1, 2, 3] as const).find((level) => editor.isActive("heading", { level })) ??
        0) as TextStyle,
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      underline: editor.isActive("underline"),
      strike: editor.isActive("strike"),
      link: editor.isActive("link"),
      canLink: canLink(editor.state),
      bulletList: editor.isActive("bulletList"),
      orderedList: editor.isActive("orderedList"),
      blockquote: editor.isActive("blockquote"),
    }),
  });

  const run = () => editor.chain().focus();
  const menu = useHoverMenu<"style">();
  const styleName = TEXT_STYLES.find((style) => style.level === state.style)?.name;

  return (
    <div className="px-3 pb-1 sm:px-6">
    <div role="toolbar" aria-label="Formatting" className="mx-auto w-fit max-w-full overflow-hidden rounded-full border bg-background">
      {/* On a small screen the row scrolls sideways, and fades at the end to say so. */}
      <div className="flex items-center gap-0.5 overflow-x-auto px-3 py-1.5 [scrollbar-width:none] max-sm:pr-9 max-sm:[mask-image:linear-gradient(to_left,transparent,black_2.25rem)]">
      <Tool icon={UndoIcon} label="Undo" keys="Ctrl+Z" disabled={!state.canUndo} onClick={() => run().undo().run()} />
      <Tool icon={RedoIcon} label="Redo" keys="Ctrl+Y" disabled={!state.canRedo} onClick={() => run().redo().run()} />
      <Divider />

      <DropdownMenu {...menu.root("style")}>
        <DropdownMenuTrigger asChild {...menu.trigger("style")}>
          <Button variant="ghost" className="w-32 shrink-0 justify-between font-normal max-sm:w-29" aria-label={`Text style: ${styleName}`}>
            {styleName} <ChevronDownIcon className="size-3.5 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          className={cn("w-52", HOVER_MENU_MOTION)}
          {...menu.content()}
        >
          {TEXT_STYLES.map((style) => (
            <DropdownMenuItem
              key={style.level}
              className={cn("py-1.5", style.preview, style.level === state.style && "bg-selected")}
              onSelect={() => setTextStyle(editor, style.level)}
            >
              {style.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Divider />

      <Tool icon={BoldIcon} label="Bold" keys="Ctrl+B" isOn={state.bold} onClick={() => run().toggleBold().run()} />
      <Tool icon={ItalicIcon} label="Italic" keys="Ctrl+I" isOn={state.italic} onClick={() => run().toggleItalic().run()} />
      <Tool icon={UnderlineIcon} label="Underline" keys="Ctrl+U" isOn={state.underline} onClick={() => run().toggleUnderline().run()} />
      <Tool icon={StrikethroughIcon} label="Strikethrough" keys="Ctrl+Shift+S" isOn={state.strike} onClick={() => run().toggleStrike().run()} />
      <Tool icon={LinkIcon} label="Link" keys="Ctrl+K" isOn={state.link} disabled={!state.canLink} onClick={onLink} />
      <Divider />

      <Tool icon={ListIcon} label="Bulleted list" keys="Ctrl+Shift+8" isOn={state.bulletList} onClick={() => run().toggleBulletList().run()} />
      <Tool icon={ListOrderedIcon} label="Numbered list" keys="Ctrl+Shift+7" isOn={state.orderedList} onClick={() => run().toggleOrderedList().run()} />
      <Tool icon={QuoteIcon} label="Quote" keys="Ctrl+Shift+B" isOn={state.blockquote} onClick={() => run().toggleBlockquote().run()} />
      {onAddImage ? <Tool icon={ImagePlusIcon} label="Add an image, or paste or drop one" onClick={onAddImage} /> : null}
      <Divider />

      <Tool icon={RemoveFormattingIcon} label="Clear formatting" onClick={() => run().unsetAllMarks().clearNodes().run()} />
      </div>
    </div>
    </div>
  );
}

function Tool({
  icon: Icon,
  label,
  keys,
  isOn,
  disabled,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  keys?: string;
  isOn?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label}
          aria-pressed={isOn}
          disabled={disabled}
          className={cn(isOn && "bg-selected hover:bg-selected")}
          // Keeps the text selection while the button is pressed.
          onMouseDown={(event) => event.preventDefault()}
          onClick={onClick}
        >
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {label}
        {keys ? <span className="opacity-70">{keys}</span> : null}
      </TooltipContent>
    </Tooltip>
  );
}

function Divider() {
  return <span aria-hidden="true" className="mx-1.5 h-5 w-px shrink-0 bg-border" />;
}

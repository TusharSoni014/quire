import { create } from "zustand";

import type { CommentAnchor } from "@/lib/api";

/** Text someone chose to comment on, before the comment is sent. */
export type CommentDraft = { quote: string; anchor: CommentAnchor };

type CommentStore = {
  isOpen: boolean;
  /** The comment that is picked out, in the panel and in the text. */
  activeId: string | null;
  draft: CommentDraft | null;
  setOpen: (isOpen: boolean) => void;
  select: (id: string | null) => void;
  start: (draft: CommentDraft) => void;
  endDraft: () => void;
  reset: () => void;
};

const closed = { isOpen: false, activeId: null, draft: null };

export const useCommentStore = create<CommentStore>()((set) => ({
  ...closed,
  setOpen: (isOpen) => set(isOpen ? { isOpen } : { isOpen, activeId: null }),
  select: (activeId) => set(activeId ? { activeId, isOpen: true } : { activeId }),
  start: (draft) => set({ draft, activeId: null, isOpen: true }),
  endDraft: () => set({ draft: null }),
  reset: () => set(closed),
}));

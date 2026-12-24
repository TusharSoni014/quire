"use client";

import { useCallback, useEffect, useReducer, useRef, type PointerEvent } from "react";

import { hoverMenuReducer } from "@/lib/hover-menu";

/** Long enough to cross the row without every menu flashing open. */
const OPEN_DELAY_MS = 90;
/** Long enough to move from the label to the list, or to overshoot a little. */
const CLOSE_DELAY_MS = 220;

const TRIGGER_ATTRIBUTE = "data-hover-menu";

type FocusEventLike = { preventDefault: () => void };

/**
 * Dropdown menus that open when the mouse rests on them. Clicking keeps one
 * open, and touch and keyboard work as they do for any other menu.
 * Spread `root`, `trigger` and `content` on the matching dropdown parts.
 */
export function useHoverMenu<Name extends string>() {
  const [state, dispatch] = useReducer(hoverMenuReducer<Name>, { status: "closed" });
  const timer = useRef<number | null>(null);
  const isOpen = state.status !== "closed";
  const openedByKeyboard = state.status === "held" && state.by === "keyboard";

  // A menu that opens by itself must not take the caret out of the text, and
  // hands it back when it closes.
  const returnFocusTo = useRef<HTMLElement | null>(null);

  const cancel = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const after = useCallback(
    (delay: number, action: () => void) => {
      cancel();
      timer.current = window.setTimeout(action, delay);
    },
    [cancel],
  );
  useEffect(() => cancel, [cancel]);

  const leave = (event: PointerEvent) => {
    if (event.pointerType === "mouse") after(CLOSE_DELAY_MS, () => dispatch({ type: "left" }));
  };

  return {
    root: (name: Name) => ({
      // A modal menu would block the mouse everywhere else, including the row.
      modal: false,
      open: isOpen && state.name === name,
      onOpenChange: (open: boolean) => {
        cancel();
        dispatch(open ? { type: "openedByKeyboard", name } : { type: "dismissed" });
      },
    }),

    trigger: (name: Name) => ({
      [TRIGGER_ATTRIBUTE]: "",
      onPointerEnter: (event: PointerEvent) => {
        if (event.pointerType !== "mouse") return;
        after(isOpen ? 0 : OPEN_DELAY_MS, () => dispatch({ type: "pointed", name }));
      },
      onPointerLeave: leave,
      onPointerDown: (event: PointerEvent) => {
        if (event.button !== 0 || event.ctrlKey) return;
        // Replaces the built-in toggle, which would close a menu that is
        // already open because the mouse is on it.
        event.preventDefault();
        cancel();
        dispatch({ type: "pressed", name });
      },
    }),

    content: () => ({
      onPointerEnter: cancel,
      onPointerLeave: leave,
      onOpenAutoFocus: (event: FocusEventLike) => {
        if (openedByKeyboard) return;
        const active = document.activeElement;
        if (active instanceof HTMLElement && !active.closest("[role=menu]")) {
          returnFocusTo.current = active;
        }
        event.preventDefault();
      },
      onCloseAutoFocus: (event: FocusEventLike) => {
        if (!returnFocusTo.current) return;
        event.preventDefault();
        if (document.activeElement === document.body) {
          returnFocusTo.current.focus({ preventScroll: true });
        }
      },
      onFocusOutside: (event: FocusEventLike) => {
        if (!openedByKeyboard) event.preventDefault();
      },
      onPointerDownOutside: (event: FocusEventLike & { target: EventTarget | null }) => {
        const isTrigger =
          event.target instanceof Element && event.target.closest(`[${TRIGGER_ATTRIBUTE}]`);
        if (isTrigger) event.preventDefault();
      },
    }),
  };
}

/** Fades and grows from the label, without sliding down the page. */
export const HOVER_MENU_MOTION =
  "duration-150 ease-out data-[side=bottom]:slide-in-from-top-0 data-[side=top]:slide-in-from-bottom-0 data-open:zoom-in-97 data-closed:zoom-out-98 motion-reduce:animate-none";

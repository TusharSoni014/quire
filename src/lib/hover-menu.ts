/**
 * Which menu of a group is open, and what keeps it open. At most one can be.
 *
 *   closed ──pointed──▶ peeking ──pressed──▶ held
 *     ▲                    │                  │
 *     └──left, dismissed───┘                  │
 *     └──dismissed, pressed again─────────────┘
 *
 * Pointing at another menu switches to it without closing the group first.
 */
export type HoverMenuState<Name extends string> =
  | { status: "closed" }
  /** The mouse is resting on it, and it closes when the mouse goes away. */
  | { status: "peeking"; name: Name }
  /** Opened by a click or the keyboard, so it stays until it is dismissed. */
  | { status: "held"; name: Name; by: "pointer" | "keyboard" };

export type HoverMenuEvent<Name extends string> =
  | { type: "pointed"; name: Name }
  | { type: "left" }
  | { type: "pressed"; name: Name }
  | { type: "openedByKeyboard"; name: Name }
  | { type: "dismissed" };

export function hoverMenuReducer<Name extends string>(
  state: HoverMenuState<Name>,
  event: HoverMenuEvent<Name>,
): HoverMenuState<Name> {
  switch (event.type) {
    case "pointed":
      if (state.status === "closed") return { status: "peeking", name: event.name };
      if (state.name === event.name) return state;
      return state.status === "held"
        ? { status: "held", name: event.name, by: "pointer" }
        : { status: "peeking", name: event.name };

    case "left":
      return state.status === "peeking" ? { status: "closed" } : state;

    case "pressed":
      return state.status === "held" && state.name === event.name
        ? { status: "closed" }
        : { status: "held", name: event.name, by: "pointer" };

    case "openedByKeyboard":
      return { status: "held", name: event.name, by: "keyboard" };

    case "dismissed":
      return state.status === "closed" ? state : { status: "closed" };
  }
}

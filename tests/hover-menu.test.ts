import { describe, expect, it } from "vitest";

import { hoverMenuReducer, type HoverMenuEvent, type HoverMenuState } from "@/lib/hover-menu";

type Name = "File" | "Edit";
const after = (...events: HoverMenuEvent<Name>[]) =>
  events.reduce<HoverMenuState<Name>>(hoverMenuReducer, { status: "closed" });

describe("menus that open on hover", () => {
  it("opens under the mouse, moves with it, and closes when it leaves", () => {
    expect(after({ type: "pointed", name: "File" })).toEqual({ status: "peeking", name: "File" });
    expect(after({ type: "pointed", name: "File" }, { type: "pointed", name: "Edit" })).toEqual({
      status: "peeking",
      name: "Edit",
    });
    expect(after({ type: "pointed", name: "File" }, { type: "left" }).status).toBe("closed");
  });

  it("keeps a menu open after a click, until the next click", () => {
    const held = after({ type: "pointed", name: "File" }, { type: "pressed", name: "File" });
    expect(held.status).toBe("held");
    expect(hoverMenuReducer(held, { type: "left" })).toBe(held);
    expect(hoverMenuReducer(held, { type: "pressed", name: "File" }).status).toBe("closed");
  });

  it("does not close a menu opened with the keyboard when the mouse moves away", () => {
    expect(after({ type: "openedByKeyboard", name: "Edit" }, { type: "left" }).status).toBe("held");
  });
});

import { describe, expect, it } from "vitest";
import * as Y from "yjs";

import { decideOpening, type Draft } from "@/lib/editor/draft";
import { contentOf, isAtMoment, momentOf, openStates, stateFromContent, TEXT_FIELD } from "@/lib/editor/merge";
import {
  canSave,
  hasUnsavedWork,
  initialSaveState,
  saveReducer,
  type SaveEvent,
  type SaveState,
} from "@/lib/editor/save-machine";
import { isSameContent } from "@/lib/editor/same-content";
import { parseContent } from "@/lib/editor/schema";

const play = (events: SaveEvent[], from: SaveState = initialSaveState(1)) =>
  events.reduce(saveReducer, from);

const page = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

describe("save state", () => {
  it("goes from an edit to saved on the new version", () => {
    const state = play([
      { type: "edited", by: "me" },
      { type: "saveStarted" },
      { type: "saveSucceeded", version: 2, at: 100 },
    ]);
    expect(state).toEqual({ status: "saved", version: 2, savedAt: 100 });
  });

  it("stays unsaved when typing continues during a save", () => {
    const state = play([
      { type: "edited", by: "me" },
      { type: "saveStarted" },
      { type: "edited", by: "me" },
      { type: "saveSucceeded", version: 2, at: 100 },
    ]);
    expect(state).toEqual({ status: "dirty", version: 2, by: "me" });
  });

  it("can be retried after a failure, from the same version", () => {
    const failed = play([
      { type: "edited", by: "me" },
      { type: "saveStarted" },
      { type: "saveFailed", message: "Offline" },
    ]);
    expect(failed).toMatchObject({ status: "failed", version: 1 });
    expect(canSave(failed)).toBe(true);
    expect(saveReducer(failed, { type: "saveStarted" }).status).toBe("saving");
  });

  it("never saves over a conflict until the person has decided", () => {
    const remote = { version: 5, editedBy: "Arjun", editedAt: "2026-12-24T10:00:00.000Z" };
    const conflict = play([
      { type: "edited", by: "me" },
      { type: "saveStarted" },
      { type: "conflictFound", remote },
      { type: "edited", by: "me" },
    ]);
    expect(conflict.status).toBe("conflict");
    expect(saveReducer(conflict, { type: "saveStarted" })).toBe(conflict);
    // Another person's save does not settle it either.
    expect(saveReducer(conflict, { type: "savedElsewhere", version: 6, at: 1, isAll: true })).toBe(conflict);
  });

  it("stays locked once access is gone, and still counts as unsaved work", () => {
    const locked = play([
      { type: "edited", by: "me" },
      { type: "saveStarted" },
      { type: "accessLost", message: "No access" },
      { type: "edited", by: "me" },
      { type: "saveStarted" },
    ]);
    expect(locked.status).toBe("locked");
    expect(hasUnsavedWork(locked)).toBe(true);
  });

  it("does not start a second save while one is running", () => {
    const saving = play([{ type: "edited", by: "me" }, { type: "saveStarted" }, { type: "edited", by: "me" }]);
    expect(saveReducer(saving, { type: "saveStarted" })).toBe(saving);
  });
});

describe("save state with other people in the document", () => {
  it("saves what others wrote, but never holds anyone back for it", () => {
    const state = play([{ type: "edited", by: "others" }]);
    expect(canSave(state)).toBe(true);
    expect(hasUnsavedWork(state)).toBe(false);
    expect(hasUnsavedWork(saveReducer(state, { type: "edited", by: "me" }))).toBe(true);
  });

  it("keeps counting your own edit as yours after someone else types", () => {
    expect(hasUnsavedWork(play([{ type: "edited", by: "me" }, { type: "edited", by: "others" }]))).toBe(true);
  });

  it("is saved when someone else's save had everything in it", () => {
    const state = play([{ type: "edited", by: "me" }, { type: "savedElsewhere", version: 2, at: 5, isAll: true }]);
    expect(state).toEqual({ status: "saved", version: 2, savedAt: 5 });
  });

  it("stays unsaved when that save was missing something", () => {
    const state = play([{ type: "edited", by: "me" }, { type: "savedElsewhere", version: 2, at: 5, isAll: false }]);
    expect(state).toEqual({ status: "dirty", version: 2, by: "me" });
  });

  it("ignores news about an older version", () => {
    const saved = initialSaveState(7);
    expect(saveReducer(saved, { type: "savedElsewhere", version: 6, at: 5, isAll: true })).toBe(saved);
  });
});

describe("opening a document that has a local draft", () => {
  const origin = 3;
  const old = stateFromContent(page("old"));
  /** What a page holds after someone added to the text there. */
  const withText = (state: Uint8Array, text: string) => {
    const document = openStates(state);
    const paragraph = document.getXmlFragment(TEXT_FIELD).get(0) as Y.XmlElement;
    (paragraph.get(0) as Y.XmlText).insert(0, text);
    return Y.encodeStateAsUpdate(document);
  };
  const draftOf = (state: Uint8Array): Draft => ({ content: contentOf(openStates(state)), state, origin, editedAt: 1 });
  const draft = draftOf(withText(old, "mine "));

  it("restores work that was not saved yet", () => {
    const opening = decideOpening({ origin, state: old, canEdit: true }, draft);
    expect(opening.kind).toBe("restored");
    expect(contentOf(opening.text)).toEqual(page("mine old"));
  });

  it("fits it together with what someone else saved in the meantime", () => {
    const opening = decideOpening({ origin, state: withText(old, "theirs "), canEdit: true }, draft);
    expect(opening.kind).toBe("restored");
    const text = contentOf(opening.text).content?.[0].content?.[0].text ?? "";
    expect(text).toContain("mine ");
    expect(text).toContain("theirs ");
    expect(text.match(/old/g)).toHaveLength(1);
  });

  it("asks first when the two don't share a history", () => {
    const opening = decideOpening({ origin: 4, state: stateFromContent(page("theirs")), canEdit: true }, draft);
    expect(opening.kind).toBe("outdated");
    expect(contentOf(opening.text)).toEqual(page("theirs"));
  });

  it("asks first when the person can no longer edit, or the draft is damaged", () => {
    expect(decideOpening({ origin, state: old, canEdit: false }, draft).kind).toBe("outdated");
    const damaged = { ...draft, state: new Uint8Array([9, 9, 9]) };
    expect(decideOpening({ origin, state: old, canEdit: true }, damaged).kind).toBe("outdated");
  });

  it("asks first about a draft from before documents had a history", () => {
    const early = { content: page("mine"), baseVersion: 3, editedAt: 1 } as unknown as Draft;
    expect(decideOpening({ origin, state: old, canEdit: true }, early).kind).toBe("outdated");
  });

  it("ignores a draft that is already saved", () => {
    expect(decideOpening({ origin, state: draft.state, canEdit: true }, draft).kind).toBe("clean");
    expect(decideOpening({ origin, state: withText(draft.state, "more "), canEdit: true }, draft).kind).toBe("clean");
  });
});

describe("merging text", () => {
  const rich = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Plan" }] },
      {
        type: "bulletList",
        content: [
          {
            type: "listItem",
            content: [
              {
                type: "paragraph",
                content: [
                  { type: "text", text: "One " },
                  { type: "text", marks: [{ type: "bold" }], text: "bold" },
                ],
              },
            ],
          },
        ],
      },
      { type: "image", attrs: { imageId: "3f0c6f0e-8f0a-4a52-9a53-0f3a8d1c2b4e", alt: "A cat", width: 10, height: 20 } },
      { type: "paragraph" },
    ],
  };

  it("turns a document into shared text and back without changing it", () => {
    const content = parseContent(rich)!;
    expect(content).not.toBeNull();
    expect(isSameContent(contentOf(openStates(stateFromContent(content))), content)).toBe(true);
  });

  it("starts the same history every time, so two people who open it together still match", () => {
    const content = parseContent(rich)!;
    expect(stateFromContent(content)).toEqual(stateFromContent(content));
    expect(isSameContent(contentOf(openStates(stateFromContent(content), stateFromContent(content))), content)).toBe(true);
  });

  it("knows whether a page still holds just what was saved", () => {
    const text = openStates(stateFromContent(page("a")));
    const moment = momentOf(text);
    expect(isAtMoment(text, moment)).toBe(true);
    text.getXmlFragment(TEXT_FIELD).push([new Y.XmlElement("paragraph")]);
    expect(isAtMoment(text, moment)).toBe(false);
  });
});

describe("content checks", () => {
  it("compares by value, whatever order the keys are in", () => {
    expect(isSameContent({ type: "a", attrs: { x: 1, y: 2 } }, { attrs: { y: 2, x: 1 }, type: "a" })).toBe(true);
    expect(isSameContent(page("a"), page("b"))).toBe(false);
    expect(isSameContent([], {})).toBe(false);
  });

  it("accepts editor content and refuses anything else", () => {
    expect(parseContent(page("hello"))).not.toBeNull();
    expect(parseContent({ type: "doc", content: [{ type: "script" }] })).toBeNull();
    expect(parseContent({ type: "doc", content: [] })).toBeNull();
    expect(parseContent("hello")).toBeNull();
    expect(parseContent(null)).toBeNull();
  });
});

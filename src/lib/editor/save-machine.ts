/**
 * Everything that can be true about a document's unsaved work, as one value.
 *
 *   saved ──edited──▶ dirty ──saveStarted──▶ saving ──saveSucceeded──▶ saved
 *     ▲                 │ ▲                    │  │        (or dirty, if there
 *     └─savedElsewhere──┘ │                    │  │         were edits meanwhile)
 *                         └────────────────────┼──├─saveFailed────▶ failed ─saveStarted─▶ saving
 *                                              │  └─conflictFound─▶ conflict (choose first)
 *                                              └─accessLost───────▶ locked (final)
 */
export type RemoteChange = { version: number; editedBy: string | null; editedAt: string };

/**
 * Whose edits are waiting to be saved. Ones that arrived live from other people
 * are saved along with yours, but they are safe in the writer's own browser, so
 * they never stop you from leaving.
 */
export type EditedBy = "me" | "others";

export type SaveState =
  | { status: "saved"; version: number; savedAt: number | null }
  | { status: "dirty"; version: number; by: EditedBy }
  | { status: "saving"; version: number; by: EditedBy; editedMeanwhile: EditedBy | null }
  | { status: "failed"; version: number; by: EditedBy; message: string }
  | { status: "conflict"; version: number; remote: RemoteChange }
  | { status: "locked"; version: number; message: string };

export type SaveEvent =
  | { type: "edited"; by: EditedBy }
  | { type: "saveStarted" }
  | { type: "saveSucceeded"; version: number; at: number }
  /** Someone else saved, or another tab did. `isAll`: nothing here is newer than that. */
  | { type: "savedElsewhere"; version: number; at: number; isAll: boolean }
  | { type: "saveFailed"; message: string }
  | { type: "conflictFound"; remote: RemoteChange }
  | { type: "accessLost"; message: string };

export function initialSaveState(version: number): SaveState {
  return { status: "saved", version, savedAt: null };
}

const both = (a: EditedBy | null, b: EditedBy): EditedBy => (a === "me" ? "me" : b);

export function saveReducer(state: SaveState, event: SaveEvent): SaveState {
  if (state.status === "locked") return state;

  switch (event.type) {
    case "edited":
      switch (state.status) {
        case "saved":
          return { status: "dirty", version: state.version, by: event.by };
        case "dirty":
        case "failed": {
          const by = both(state.by, event.by);
          return by === state.by ? state : { ...state, by };
        }
        case "saving": {
          const editedMeanwhile = both(state.editedMeanwhile, event.by);
          return editedMeanwhile === state.editedMeanwhile ? state : { ...state, editedMeanwhile };
        }
        default:
          return state;
      }

    case "saveStarted":
      return state.status === "dirty" || state.status === "failed"
        ? { status: "saving", version: state.version, by: state.by, editedMeanwhile: null }
        : state;

    case "saveSucceeded":
      if (state.status !== "saving") return state;
      return state.editedMeanwhile
        ? { status: "dirty", version: event.version, by: state.editedMeanwhile }
        : { status: "saved", version: event.version, savedAt: event.at };

    case "savedElsewhere":
      if (state.status === "conflict" || event.version < state.version) return state;
      if (state.status === "saving" || !event.isAll) return { ...state, version: event.version };
      return { status: "saved", version: event.version, savedAt: event.at };

    case "saveFailed":
      return state.status === "saving"
        ? {
            status: "failed",
            version: state.version,
            by: state.editedMeanwhile ? both(state.by, state.editedMeanwhile) : state.by,
            message: event.message,
          }
        : state;

    case "conflictFound":
      return { status: "conflict", version: state.version, remote: event.remote };

    case "accessLost":
      return { status: "locked", version: state.version, message: event.message };
  }
}

/** True when a save may start now. A conflict needs the person to choose first. */
export function canSave(state: SaveState) {
  return state.status === "dirty" || state.status === "failed";
}

/** True when closing the page would leave your own work off the server. */
export function hasUnsavedWork(state: SaveState) {
  switch (state.status) {
    case "saved":
      return false;
    case "dirty":
    case "failed":
      return state.by === "me";
    case "saving":
      return state.by === "me" || state.editedMeanwhile === "me";
    default:
      return true;
  }
}

import { create } from "zustand";

import { localImageReducer, type LocalImage, type LocalImageEvent } from "@/lib/editor/local-image";
import {
  initialSaveState,
  saveReducer,
  type SaveEvent,
  type SaveState,
} from "@/lib/editor/save-machine";

type Images = Record<string, LocalImage>;

type EditorStore = {
  /** Goes up each time a document is opened, so late answers for the last one are ignored. */
  session: number;
  save: SaveState;
  /** False when this browser could not keep a local copy of the unsaved work. */
  isBackedUp: boolean;
  /** Pictures added on this page, by id. */
  images: Images;
  /** How often each picture from someone else was announced, so a missing one is asked for again. */
  arrivals: Record<string, number>;
  /** Starts fresh for the document that was just opened. */
  open: (version: number, draft?: { isRestored: boolean; images: { id: string; blob: Blob }[] }) => void;
  /** Stops protecting the text, once it is safe elsewhere or no longer wanted. */
  release: () => void;
  dispatch: (event: SaveEvent) => void;
  setBackedUp: (isBackedUp: boolean) => void;
  /** Adds a picture. Without a file yet, it waits for a "ready" event. */
  addImage: (id: string, blob: Blob | null) => void;
  dispatchImage: (id: string, event: LocalImageEvent) => void;
  imageArrived: (id: string) => void;
};

const local = (blob: Blob): LocalImage => ({ status: "local", blob, url: URL.createObjectURL(blob) });

function releaseUrls(images: Images) {
  for (const image of Object.values(images)) {
    if (image.status !== "preparing") URL.revokeObjectURL(image.url);
  }
}

/** State of the one document that is open, read by the header, toolbar and dialogs. */
export const useEditorStore = create<EditorStore>()((set, get) => ({
  session: 0,
  save: initialSaveState(1),
  isBackedUp: true,
  images: {},
  arrivals: {},
  open: (version, draft) => {
    releaseUrls(get().images);
    const fresh = initialSaveState(version);
    set({
      session: get().session + 1,
      save: draft?.isRestored ? saveReducer(fresh, { type: "edited", by: "me" }) : fresh,
      isBackedUp: true,
      arrivals: {},
      images: Object.fromEntries((draft?.images ?? []).map(({ id, blob }) => [id, local(blob)])),
    });
  },
  release: () => set((state) => ({ save: initialSaveState(state.save.version) })),
  dispatch: (event) =>
    set((state) => {
      const save = saveReducer(state.save, event);
      return save === state.save ? state : { save };
    }),
  setBackedUp: (isBackedUp) => set({ isBackedUp }),
  addImage: (id, blob) =>
    set((state) => ({
      images: { ...state.images, [id]: blob ? local(blob) : { status: "preparing" } },
    })),
  imageArrived: (id) => set(({ arrivals }) => ({ arrivals: { ...arrivals, [id]: (arrivals[id] ?? 0) + 1 } })),
  dispatchImage: (id, event) =>
    set((state) => {
      const image = state.images[id];
      const next = image && localImageReducer(image, event);
      return !next || next === image ? state : { images: { ...state.images, [id]: next } };
    }),
}));

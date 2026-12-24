import { create } from "zustand";

import type { PointerPlace } from "@/lib/live/notice";

/**
 *   starting ──server answered──▶ joining ──text is in step──▶ live
 *      ▲                             ▲                          │
 *      │                             └──────── waiting ◀──dropped
 *      └── opened                              (trying again by itself)
 *
 * `off` means that this Quire has no live server. Writing and saving work the
 * same in every one of them.
 */
export type LiveStatus = "off" | "starting" | "joining" | "live" | "waiting";

/** Someone else's open page. A person with two tabs is here twice. */
export type LivePerson = {
  client: number;
  id: string;
  name: string;
  image: string | null;
  colour: string;
  canEdit: boolean;
};

type LiveStore = {
  status: LiveStatus;
  people: LivePerson[];
  pointers: Record<number, PointerPlace>;
  setStatus: (status: LiveStatus) => void;
  setPeople: (people: LivePerson[]) => void;
  movePointer: (client: number, at: PointerPlace | null) => void;
  leave: () => void;
};

/** Who else is in the open document. */
export const useLiveStore = create<LiveStore>()((set) => ({
  status: "off",
  people: [],
  pointers: {},
  setStatus: (status) => set({ status }),
  setPeople: (people) =>
    set(({ pointers }) => ({
      people,
      pointers: Object.fromEntries(Object.entries(pointers).filter(([client]) => people.some((p) => p.client === Number(client)))),
    })),
  movePointer: (client, at) =>
    set(({ pointers }) => {
      const next = { ...pointers };
      if (at) next[client] = at;
      else delete next[client];
      return { pointers: next };
    }),
  leave: () => set({ status: "off", people: [], pointers: {} }),
}));

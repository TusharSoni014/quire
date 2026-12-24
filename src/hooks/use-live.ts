"use client";

import { HocuspocusProvider } from "@hocuspocus/provider";
import { useCallback, useEffect, useRef } from "react";
import type { Awareness } from "y-protocols/awareness";
import type * as Y from "yjs";

import { api } from "@/lib/api";
import { readNotice, type LiveNotice } from "@/lib/live/notice";
import { useLiveStore, type LivePerson } from "@/stores/live-store";

const TRY_AGAIN_AFTER_MS = 5_000;
/** Attempts get further apart, but nobody should wait half a minute for a server that is back. */
const LONGEST_PAUSE_MS = 6_000;

/**
 * Connects an open document to the other people in it. Edits, carets and notices
 * go through the live server; saving does not. When it can't be reached, the
 * page goes on alone and catches up later.
 */
export function useLive({
  documentId,
  origin,
  text,
  awareness,
  onNotice,
  onMoved,
}: {
  documentId: string;
  origin: number;
  text: Y.Doc;
  awareness: Awareness;
  onNotice: (notice: LiveNotice) => void;
  /** The document has a new history, so this copy can't join the others any more. */
  onMoved: () => void;
}) {
  const provider = useRef<HocuspocusProvider | null>(null);
  const cleaning = useRef(0);
  const handlers = useRef({ onNotice, onMoved });
  useEffect(() => {
    handlers.current = { onNotice, onMoved };
  });

  useEffect(() => {
    const { setStatus, setPeople, movePointer, leave } = useLiveStore.getState();
    let isOver = false;
    let timer = 0;
    window.clearTimeout(cleaning.current);
    const later = (action: () => void, delay: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(action, delay);
    };

    const showPeople = () => {
      const people: LivePerson[] = [];
      for (const [client, state] of awareness.getStates()) {
        const user = state.user as (Omit<LivePerson, "client" | "colour"> & { color: string }) | undefined;
        if (client === text.clientID || !user?.id) continue;
        people.push({ client, id: user.id, name: user.name, image: user.image, colour: user.color, canEdit: user.canEdit });
      }
      const known = useLiveStore.getState().people;
      if (JSON.stringify(known) !== JSON.stringify(people)) setPeople(people);
    };

    // The first time, "waiting" would be wrong: nothing was lost yet.
    let wasLive = false;
    const setAway = () => setStatus(wasLive ? "waiting" : "starting");

    const join = async () => {
      let first;
      try {
        first = await api.getLiveRoom(documentId);
      } catch {
        if (isOver) return;
        later(join, TRY_AGAIN_AFTER_MS);
        return;
      }
      if (isOver) return;
      if (!first) {
        setStatus("off");
        return;
      }
      if (first.origin !== origin) {
        handlers.current.onMoved();
        return;
      }

      let ticket: string | null = first.ticket;
      const connection = new HocuspocusProvider({
        url: first.url,
        name: first.room,
        maxDelay: LONGEST_PAUSE_MS,
        document: text,
        awareness,
        // Every connection takes a new ticket, so access is checked each time.
        token: async () => {
          const unused = ticket;
          ticket = null;
          if (unused) return unused;
          const next = await api.getLiveRoom(documentId);
          if (next?.room !== first.room) {
            handlers.current.onMoved();
            throw new Error("This document has moved to another room.");
          }
          return next.ticket;
        },
        onConnect: () => setStatus("joining"),
        onSynced: ({ state }) => {
          if (!state) return;
          wasLive = true;
          setStatus("live");
        },
        onDisconnect: setAway,
        onAuthenticationFailed: () => {
          setAway();
          later(() => {
            connection.configuration.websocketProvider.disconnect();
            void connection.configuration.websocketProvider.connect();
          }, TRY_AGAIN_AFTER_MS);
        },
        onStateless: ({ payload }) => {
          const notice = readNotice(payload);
          if (notice?.what === "pointer") movePointer(notice.client, notice.at);
          else if (notice) handlers.current.onNotice(notice);
        },
      });
      provider.current = connection;
    };

    setStatus("starting");
    awareness.on("change", showPeople);
    // On the next tick, because development mounts everything twice at first.
    later(() => void join(), 0);
    return () => {
      isOver = true;
      window.clearTimeout(timer);
      awareness.off("change", showPeople);
      provider.current?.destroy();
      provider.current = null;
      leave();
      // Not at once: in development this runs once more right after the first time.
      cleaning.current = window.setTimeout(() => awareness.destroy(), 1_000);
    };
  }, [awareness, documentId, origin, text]);

  const send = useCallback((notice: LiveNotice) => {
    if (useLiveStore.getState().people.length > 0) provider.current?.sendStateless(JSON.stringify(notice));
  }, []);
  return { send };
}

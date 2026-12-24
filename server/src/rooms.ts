import { Hocuspocus, type Connection } from "@hocuspocus/server";

import { readJoinTicket, type Guest } from "./ticket.js";

/** Even a healthy connection ends after this long, so access is checked again. */
const CHECK_ACCESS_EVERY_MS = 30 * 60_000;
const MAX_NOTICE_LENGTH = 200_000;

/** Ends the whole connection. The page then connects again, which takes a new ticket. */
const disconnect = (connection: Connection) => connection.webSocket.close(4001, "Access is checked again");

export type Rooms = Hocuspocus<Guest>;

/** What people may tell each other, and who may say it. */
const NOTICES: Record<string, (guest: Guest) => boolean> = {
  saved: (guest) => guest.canEdit,
  renamed: (guest) => guest.canEdit,
  image: (guest) => guest.canEdit,
  commented: (guest) => guest.canComment,
  pointer: () => true,
};

/**
 * One room per open document. It lives in memory and only while someone is in it:
 * every page brings the text along, and the app is what saves it. So this server
 * needs no database, and a restart loses nothing.
 */
export function createRooms(key: Uint8Array) {
  const rooms = new Hocuspocus<Guest>({
    quiet: true,
    // Text and notices leave in the order they came in. A "saved" notice must
    // never overtake the words it is about.
    flushDelay: false,

    async onAuthenticate({ token, documentName, connectionConfig }) {
      const guest = await readJoinTicket(token, key, documentName);
      connectionConfig.readOnly = !guest.canEdit;
      return guest;
    },

    async connected({ connection }) {
      const timer = setTimeout(() => disconnect(connection), CHECK_ACCESS_EVERY_MS);
      timer.unref();
      connection.onClose(() => clearTimeout(timer));
    },

    async beforeHandleAwareness({ states, context }) {
      if (!context) return;
      // The name on a cursor comes from the ticket, whatever the page says.
      const { id, name, image, canEdit } = context;
      for (const state of states.values()) state.user = { ...state.user, id, name, image, canEdit };
    },

    async onStateless({ payload, connection, document }) {
      if (payload.length > MAX_NOTICE_LENGTH) return;
      let what: unknown;
      try {
        what = (JSON.parse(payload) as { what?: unknown } | null)?.what;
      } catch {
        return;
      }
      const guest = connection.context as Guest;
      if (typeof what !== "string" || !Object.hasOwn(NOTICES, what) || !NOTICES[what](guest)) return;
      document.broadcastStateless(payload, (other: Connection) => other !== connection);
    },
  });

  /** Sends someone out, or everyone. Their page asks the app again before it comes back. */
  const accessChanged = (documentId: string, userId: string | null) => {
    let count = 0;
    for (const document of rooms.documents.values()) {
      if (!document.name.startsWith(`${documentId}.`)) continue;
      for (const connection of document.getConnections()) {
        if (userId !== null && (connection.context as Guest).id !== userId) continue;
        connection.sendStateless(JSON.stringify({ what: "access" }));
        disconnect(connection);
        count += 1;
      }
    }
    return count;
  };

  return { rooms, accessChanged };
}

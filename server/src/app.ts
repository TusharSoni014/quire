import type { Server } from "node:http";

import { serve, upgradeWebSocket } from "@hono/node-server";
import { Hono } from "hono";
import { WebSocketServer } from "ws";

import type { Config } from "./config.js";
import { createRooms, type Rooms } from "./rooms.js";
import { readAccessChange } from "./ticket.js";

/** Room for the longest document and little more. */
const MAX_MESSAGE_BYTES = 5 * 1024 * 1024;

export function createApp({ key, origins }: Pick<Config, "key" | "origins">) {
  const { rooms, accessChanged } = createRooms(key);
  const app = new Hono();

  app.get("/", (c) => c.text("Quire live server. The app is somewhere else."));
  app.get("/health", (c) => c.json({ ok: true, rooms: rooms.getDocumentsCount(), people: rooms.getConnectionsCount() }));

  app.get(
    "/live",
    async (c, next) => {
      const origin = c.req.header("origin");
      if (origin && !origins.includes(origin)) return c.text("This page can't connect here.", 403);
      await next();
    },
    upgradeWebSocket((c) => {
      let guest: ReturnType<Rooms["handleConnection"]> | null = null;
      return {
        onOpen(_event, socket) {
          guest = rooms.handleConnection(socket.raw!, c.req.raw);
        },
        onMessage(event) {
          if (event.data instanceof ArrayBuffer) guest?.handleMessage(new Uint8Array(event.data));
        },
        onClose(event) {
          guest?.handleClose({ code: event.code, reason: event.reason });
        },
      };
    }),
  );

  app.post("/access-changed", async (c) => {
    const token = c.req.header("authorization")?.replace(/^Bearer /, "") ?? "";
    try {
      const { documentId, userId } = await readAccessChange(token, key);
      return c.json({ disconnected: accessChanged(documentId, userId) });
    } catch {
      return c.json({ error: "This request isn't signed by the app." }, 401);
    }
  });

  app.notFound((c) => c.json({ error: "There is nothing here." }, 404));
  return { app, rooms };
}

export function start(config: Config) {
  const { app, rooms } = createApp(config);
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
  return new Promise<{ port: number; stop: () => Promise<void> }>((resolve) => {
    const server = serve(
      { fetch: app.fetch, port: config.port, websocket: { server: sockets } },
      ({ port }) =>
        resolve({
          port,
          stop: async () => {
            const closed = new Promise<void>((done) => server.close(() => done()));
            rooms.closeConnections();
            for (const socket of sockets.clients) socket.terminate();
            (server as Server).closeAllConnections?.();
            await closed;
          },
        }),
    );
  });
}

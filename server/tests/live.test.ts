import { HocuspocusProvider } from "@hocuspocus/provider";
import { SignJWT } from "jose";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import * as Y from "yjs";

import { start } from "../src/app.js";
import { readConfig } from "../src/config.js";

const SECRET = "a-secret-that-only-these-tests-use-123";
const ORIGIN = "http://localhost:3000";
const key = new TextEncoder().encode(SECRET);

const sign = (audience: string, claims: Record<string, unknown>, { secret = key, lifetime = "1m" } = {}) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(audience)
    .setExpirationTime(lifetime)
    .sign(secret);

type Role = "editor" | "commenter" | "viewer";
const ticket = (id: string, room: string, role: Role = "editor") =>
  sign("join", {
    sub: id,
    room,
    name: id.toUpperCase(),
    canEdit: role === "editor",
    canComment: role !== "viewer",
  });

let live: Awaited<ReturnType<typeof start>>;
const open: HocuspocusProvider[] = [];

beforeAll(async () => {
  live = await start({ key, origins: [ORIGIN], port: 0 });
});
afterEach(() => open.splice(0).forEach((page) => page.destroy()));
afterAll(() => live.stop());

class PageSocket extends WebSocket {
  constructor(url: string) {
    super(url, { origin: ORIGIN });
  }
}

async function until(test: () => boolean, what: string) {
  const end = Date.now() + 1_500;
  while (!test()) {
    if (Date.now() > end) throw new Error(`Waited too long for: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/** One browser tab in a room. */
function visit(room: string, token: () => Promise<string>, text = "") {
  const document = new Y.Doc();
  if (text) document.getText("body").insert(0, text);
  const seen = { refused: false, notices: [] as string[], joined: 0 };
  const page = new HocuspocusProvider({
    url: `ws://localhost:${live.port}/live`,
    name: room,
    document,
    token,
    delay: 50,
    minDelay: 20,
    WebSocketPolyfill: PageSocket,
    onSynced: () => (seen.joined += 1),
    onAuthenticationFailed: () => (seen.refused = true),
    onStateless: ({ payload }) => seen.notices.push(payload),
  });
  open.push(page);
  return { page, document, seen, text: () => document.getText("body").toString() };
}
const enter = async (id: string, room: string, role: Role = "editor", text = "") => {
  const guest = visit(room, () => ticket(id, room, role), text);
  await until(() => guest.page.isSynced, `${id} to join`);
  return guest;
};

describe("a room", () => {
  it("shows each person what the others write", async () => {
    const maya = await enter("maya", "doc.1", "editor", "Hello");
    const arjun = await enter("arjun", "doc.1");
    await until(() => arjun.text() === "Hello", "the text to arrive");
    arjun.document.getText("body").insert(5, " there");
    await until(() => maya.text() === "Hello there", "the edit to arrive");
  });

  it("keeps rooms apart", async () => {
    const maya = await enter("maya", "doc-a.1", "editor", "Mine");
    const arjun = await enter("arjun", "doc-b.1");
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(arjun.text()).toBe("");
    expect(maya.text()).toBe("Mine");
  });

  it("lets viewers and commenters read but never write", async () => {
    const maya = await enter("maya", "doc.2", "editor", "Plan");
    for (const role of ["viewer", "commenter"] as const) {
      const guest = await enter(role, "doc.2", role);
      await until(() => guest.text() === "Plan", "the text to arrive");
      guest.document.getText("body").insert(0, "Not allowed ");
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(maya.text()).toBe("Plan");
  });

  it("names people from their ticket, not from what their page claims", async () => {
    const maya = await enter("maya", "doc.3");
    const mallory = await enter("mallory", "doc.3", "viewer");
    mallory.page.setAwarenessField("user", { id: "boss", name: "The Boss", color: "#123456" });
    const others = () => [...maya.page.awareness!.getStates().values()].map((state) => state.user?.name);
    await until(() => others().includes("MALLORY"), "the name to arrive");
    expect(others()).not.toContain("The Boss");
  });

  it("passes notices on, from people who may send them", async () => {
    const maya = await enter("maya", "doc.4");
    const lena = await enter("lena", "doc.4", "commenter");
    lena.page.sendStateless(JSON.stringify({ what: "saved", version: 9, moment: "" }));
    lena.page.sendStateless(JSON.stringify({ what: "access" }));
    lena.page.sendStateless("not json");
    lena.page.sendStateless(JSON.stringify({ what: "commented" }));
    await until(() => maya.seen.notices.length > 0, "a notice");
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(maya.seen.notices).toEqual(['{"what":"commented"}']);
    expect(lena.seen.notices).toEqual([]);
  });

  it("delivers the last words before the notice that they are saved", async () => {
    const maya = await enter("maya", "doc.5");
    const arjun = await enter("arjun", "doc.5");
    let atNotice = "";
    arjun.page.on("stateless", () => (atNotice = arjun.text()));
    for (let line = 0; line < 50; line += 1) maya.document.getText("body").insert(0, "x");
    maya.page.sendStateless(JSON.stringify({ what: "saved", version: 2, moment: "" }));
    await until(() => arjun.seen.notices.length === 1, "the notice");
    expect(atNotice).toHaveLength(50);
  });
});

describe("getting in", () => {
  const refused = async (room: string, token: Promise<string>) => {
    const guest = visit(room, () => token, "Secret");
    await until(() => guest.seen.refused, "a refusal");
    expect(guest.page.isSynced).toBe(false);
  };

  it("refuses a ticket for another room", () => refused("doc.6", ticket("maya", "other.1")));
  it("refuses a ticket that is too old", () =>
    refused("doc.6", sign("join", { sub: "maya", room: "doc.6", canEdit: true }, { lifetime: "-1s" })));
  it("refuses a ticket signed by someone else", () =>
    refused("doc.6", sign("join", { sub: "maya", room: "doc.6" }, { secret: new TextEncoder().encode("x".repeat(40)) })));
  it("refuses a ticket meant for something else", () =>
    refused("doc.6", sign("access", { sub: "maya", room: "doc.6", documentId: "doc" })));

  it("refuses pages from other sites", async () => {
    const socket = new WebSocket(`ws://localhost:${live.port}/live`, { origin: "https://evil.example" });
    const status = await new Promise((resolve) => {
      socket.on("unexpected-response", (_request, response) => resolve(response.statusCode));
      socket.on("open", () => resolve("opened"));
      socket.on("error", () => {});
    });
    expect(status).toBe(403);
  });
});

describe("a change of access", () => {
  const change = async (body: Record<string, unknown>, audience = "access") =>
    fetch(`http://localhost:${live.port}/access-changed`, {
      method: "POST",
      headers: { authorization: `Bearer ${await sign(audience, body)}` },
    });

  it("sends the person out, and lets them back in only as what they are now", async () => {
    let role: Role = "editor";
    const maya = await enter("maya", "doc.7", "editor", "Plan");
    const arjun = visit("doc.7", () => ticket("arjun", "doc.7", role));
    await until(() => arjun.page.isSynced, "arjun to join");

    role = "viewer";
    expect(await (await change({ documentId: "doc", userId: "arjun" })).json()).toEqual({ disconnected: 1 });
    await until(() => arjun.seen.joined === 2, "arjun to come back");
    expect(arjun.seen.notices).toEqual(['{"what":"access"}']);
    arjun.document.getText("body").insert(0, "Late ");
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(maya.text()).toBe("Plan");
    expect(maya.seen.joined).toBe(1);
  });

  it("only listens to the app", async () => {
    expect((await change({ documentId: "doc", userId: null }, "join")).status).toBe(401);
    expect((await fetch(`http://localhost:${live.port}/access-changed`, { method: "POST" })).status).toBe(401);
  });
});

it("refuses to start without a real secret or the app's address", () => {
  expect(() => readConfig({ APP_ORIGINS: ORIGIN })).toThrow("LIVE_SECRET");
  expect(() => readConfig({ LIVE_SECRET: "short", APP_ORIGINS: ORIGIN })).toThrow("LIVE_SECRET");
  expect(() => readConfig({ LIVE_SECRET: SECRET })).toThrow("APP_ORIGINS");
  expect(readConfig({ LIVE_SECRET: SECRET, APP_ORIGINS: "https://a.example/, https://b.example" }).origins).toEqual([
    "https://a.example",
    "https://b.example",
  ]);
});

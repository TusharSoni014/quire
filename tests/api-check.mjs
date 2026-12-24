/**
 * Walks the real API as two people. Needs a running app and seeded accounts:
 *   npm run dev      (in one terminal)
 *   npm run check:api
 * It only touches documents it creates, and deletes them at the end.
 */
import { createRequire } from "node:module";

import { config } from "dotenv";

import { fromBase64, toBase64 } from "../src/lib/bytes.ts";
import { contentOf, openStates, TEXT_FIELD } from "../src/lib/editor/merge.ts";

// The same copy of Yjs that the app's own files load. Two copies don't understand each other.
const Y = createRequire(import.meta.url)("yjs");

config({ path: [".env.local", ".env"], quiet: true });

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const PASSWORD = process.env.DEMO_PASSWORD;
if (!PASSWORD) throw new Error("Set DEMO_PASSWORD in .env.local, the same one the accounts were seeded with.");

let failures = 0;
function check(name, passed, detail = "") {
  if (!passed) failures += 1;
  console.log(`${passed ? "  ok  " : " FAIL "} ${name}${passed ? "" : `  ${detail}`}`);
}

function person() {
  const cookies = new Map();
  const call = async (path, { json, ...init } = {}) => {
    const response = await fetch(BASE + path, {
      redirect: "manual",
      ...init,
      headers: {
        cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join("; "),
        ...(json === undefined ? {} : { "content-type": "application/json" }),
        ...init.headers,
      },
      body: json === undefined ? init.body : JSON.stringify(json),
    });
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(";");
      const at = pair.indexOf("=");
      cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
    const text = await response.text();
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {
      // Not JSON, for example a page or a file.
    }
    return { status: response.status, body, text, headers: response.headers };
  };
  const signIn = async (email, password = PASSWORD) => {
    const { body } = await call("/api/auth/csrf");
    const form = new URLSearchParams({ csrfToken: body.csrfToken, email, password, json: "true" });
    return call("/api/auth/callback/credentials", { method: "POST", body: form });
  };
  return { call, signIn };
}

/** A document open in someone's browser: read it, write in it, save it. */
async function openPage(who, path) {
  const { body } = await who.call(path);
  const text = openStates(fromBase64(body.state));
  return {
    origin: body.origin,
    version: body.version,
    text: () => JSON.stringify(contentOf(text)),
    content: () => contentOf(text),
    write(words) {
      const paragraph = new Y.XmlElement("paragraph");
      const line = new Y.XmlText();
      line.insert(0, words, { bold: {} });
      paragraph.insert(0, [line]);
      text.getXmlFragment(TEXT_FIELD).push([paragraph]);
    },
    async save(changes = {}) {
      const json = { state: toBase64(Y.encodeStateAsUpdate(text)), origin: body.origin, ...changes };
      const answer = await who.call(path, { method: "PATCH", json });
      if (answer.status === 200) Y.applyUpdate(text, fromBase64(answer.body.missing));
      return answer;
    },
  };
}

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const withImage = (imageId) => ({
  type: "doc",
  content: [{ type: "image", attrs: { imageId, alt: "", width: 1, height: 1 } }, { type: "paragraph" }],
});

const maya = person();
const arjun = person();
const visitor = person();

const wrong = await visitor.signIn("maya@example.com", "not-the-password");
check("a wrong password is refused", wrong.status === 401, wrong.status);
await Promise.all([maya.signIn("maya@example.com"), arjun.signIn("arjun@example.com")]);
check("signed-out people get 401", (await visitor.call("/api/documents")).status === 401);

const created = await maya.call("/api/documents", { method: "POST", json: { title: "API check" } });
check("create", created.status === 201, created.text);
const path = `/api/documents/${created.body.id}`;
const made = [path];

try {
  const mine = await openPage(maya, path);
  mine.write("first");
  const saved = await mine.save();
  check("save moves to version 2", saved.body?.version === 2, saved.text);
  const reopened = await maya.call(path);
  check("formatting survives a reload", (await openPage(maya, path)).text().includes('"type":"bold"'), reopened.text);
  const repeat = await mine.save();
  check("repeating a save whose answer was lost is fine", repeat.body?.version === 2, repeat.text);
  check("text that isn't a document is refused", (await mine.save({ state: toBase64(new Uint8Array([1, 2, 3])) })).status === 400);
  const odd = new Y.Doc();
  odd.getXmlFragment(TEXT_FIELD).push([new Y.XmlElement("script")]);
  const junk = await mine.save({ state: toBase64(Y.encodeStateAsUpdate(odd)) });
  check("content the editor can't open is refused", junk.status === 400, junk.text);

  const etag = reopened.headers.get("etag");
  const again = await maya.call(path, { headers: { "if-none-match": etag } });
  check("an unchanged document answers 304 with no body", again.status === 304 && again.text === "", again.status);
  await maya.call(path, { method: "PATCH", json: { title: "API check, renamed" } });
  const changed = await maya.call(path, { headers: { "if-none-match": etag } });
  check("a changed one is sent in full", changed.status === 200 && changed.body.title.endsWith("renamed"), changed.status);
  const shelf = (await maya.call("/api/documents")).body.owned.find((d) => d.id === created.body.id);
  check("the list carries the first lines", shelf.preview.some((line) => line.text === "first"), JSON.stringify(shelf.preview));

  check("a stranger gets 404, not 403", (await arjun.call(path)).status === 404);
  const share = (email, role, who = maya) => who.call(`${path}/shares`, { method: "POST", json: { email, role } });
  check("sharing with an unknown email explains itself", (await share("nobody@example.com", "VIEWER")).body?.error?.code === "NO_ACCOUNT");
  check("sharing with yourself is refused", (await share("maya@example.com", "VIEWER")).status === 400);

  const asViewer = await share(" Arjun@Example.com ", "VIEWER");
  check("share as viewer", asViewer.status === 201, asViewer.text);
  const arjunId = asViewer.body?.[0]?.user?.id;
  check("a viewer can read", (await arjun.call(path)).body?.role === "viewer");
  const his = await openPage(arjun, path);
  his.write("no");
  check("a viewer can't save", (await his.save()).status === 403);
  check("a viewer can't comment", (await arjun.call(`${path}/comments`, { method: "POST", json: { body: "Hm" , quote: "first", anchor: { from: {}, to: {} } } })).status === 403);
  check("a viewer can't see older versions", (await arjun.call(`${path}/versions`)).status === 403);
  check("a viewer can't rename", (await arjun.call(path, { method: "PATCH", json: { title: "no" } })).status === 403);
  const lists = (await arjun.call("/api/documents")).body;
  check("it shows under shared, not owned", lists.shared.some((d) => d.id === created.body.id) && !lists.owned.some((d) => d.id === created.body.id));

  const imageId = crypto.randomUUID();
  const imagePath = `${path}/images/${imageId}`;
  const putImage = (who, body, to = imagePath) => who.call(to, { method: "PUT", body, headers: { "content-type": "image/png" } });
  const canStore = (await maya.call(path)).body.canAddImages;
  if (canStore) {
    check("a viewer can't add an image", (await putImage(arjun, PNG)).status === 403);
    check("a stranger can't either", (await putImage(visitor, PNG)).status === 401);
    check("a file that only claims to be an image is refused", (await putImage(maya, "<svg></svg>")).status === 415);
    check("an image over 4 MB is refused", (await putImage(maya, Buffer.alloc(4 * 1024 * 1024 + 1))).status === 413);
    check("a made-up image id is refused", (await putImage(maya, PNG, `${path}/images/nope`)).status === 400);
    check("add an image", (await putImage(maya, PNG)).status === 204);
    check("sending it again is harmless", (await putImage(maya, PNG)).status === 204);
    const seen = await arjun.call(imagePath);
    check("a viewer can see it, with its real type", seen.status === 200 && seen.headers.get("content-type") === "image/png", seen.status);
    check("signed-out people can't", (await visitor.call(imagePath)).status === 401);
    const known = await arjun.call(imagePath, { headers: { "if-none-match": seen.headers.get("etag") } });
    check("the browser's copy of it is reused", known.status === 304, known.status);

    const copy = await maya.call("/api/documents", { method: "POST", json: { content: withImage(imageId), copyImagesFrom: created.body.id } });
    made.push(`/api/documents/${copy.body.id}`);
    check("a copied document gets its own images", copy.body.missingImages.length === 0 && (await maya.call(`/api/documents/${copy.body.id}/images/${imageId}`)).status === 200, copy.text);
    const blind = await arjun.call("/api/documents", { method: "POST", json: { content: withImage(imageId), copyImagesFrom: copy.body.id } });
    check("images can't be copied out of a document you can't open", blind.body.missingImages.length === 1, blind.text);
    check("clean up that document", (await arjun.call(`/api/documents/${blind.body.id}`, { method: "DELETE" })).status === 204);
  } else console.log(" skip  images (R2 is not configured)");

  const setRole = (role, who = maya) => who.call(`${path}/shares/${arjunId}`, { method: "PATCH", json: { role } });
  const comment = (who, json) => who.call(`${path}/comments`, { method: "POST", json });
  const comments = async () => (await maya.call(`${path}/comments`)).body;
  const about = { quote: "first", anchor: { from: { tname: "body" }, to: { tname: "body" } } };

  await setRole("COMMENTER");
  check("a commenter still can't save", (await his.save()).status === 403);
  const asked = await comment(arjun, { body: " Is this right? ", ...about });
  check("a commenter can comment", asked.status === 201, asked.text);
  check("an empty comment is refused", (await comment(arjun, { body: "  ", ...about })).status === 400);
  check("anyone in the document can answer", (await comment(maya, { body: "Yes", parentId: asked.body.id })).status === 201);
  const [thread] = await comments();
  check("the thread shows both, with their authors", thread.body === "Is this right?" && thread.author.id === arjunId && thread.replies[0].body === "Yes", JSON.stringify(thread));
  const byArjun = (id, init) => arjun.call(`${path}/comments/${id}`, init);
  check("a commenter can resolve it", (await byArjun(thread.id, { method: "PATCH", json: { resolved: true } })).status === 204);
  check("and it says who did", (await comments())[0].resolvedBy?.id === arjunId);
  await comment(maya, { body: "One more thing", parentId: thread.id });
  check("an answer opens it again", (await comments())[0].resolvedAt === null);
  check("nobody deletes someone else's comment", (await byArjun(thread.replies[0].id, { method: "DELETE" })).status === 403);
  check("the owner may", (await maya.call(`${path}/comments/${thread.id}`, { method: "DELETE" })).status === 204);
  check("and its answers go with it", (await comments()).length === 0);

  await setRole("EDITOR");
  const theirs = await openPage(arjun, path);
  theirs.write("from arjun");
  mine.write("from maya");
  const [one, two] = await Promise.all([theirs.save(), mine.save()]);
  check("two people can save at the same moment", one.status === 200 && two.status === 200 && Math.max(one.body.version, two.body.version) === 4, one.text + two.text);
  const both = (await openPage(maya, path)).text();
  check("and both texts are kept", both.includes("from arjun") && both.includes("from maya"), both);
  const other = await mine.save({ origin: mine.origin + 50 });
  check("text with another history is refused, and says who saved", other.status === 409 && Boolean(other.body.error.details.editedBy), other.text);
  check("an editor can't share", (await share("maya@example.com", "VIEWER", arjun)).status === 403);
  check("an editor can't delete", (await arjun.call(path, { method: "DELETE" })).status === 403);

  await new Promise((resolve) => setTimeout(resolve, 1_500));
  const versions = await arjun.call(`${path}/versions`);
  check("an editor sees every saved version", versions.body?.map(({ version }) => version).join() === "4,3,2,1", versions.text);
  const second = await arjun.call(`${path}/versions/2`);
  check("an old version still has its own text", second.text.includes("first") && !second.text.includes("from"), second.text);
  check("a version that never was is a 404", (await arjun.call(`${path}/versions/99`)).status === 404);

  await setRole("MANAGER");
  const manages = await share("nobody@example.com", "VIEWER", arjun);
  check("a manager may share", manages.body?.error?.code === "NO_ACCOUNT", manages.text);
  check("but not with the owner", (await share("maya@example.com", "VIEWER", arjun)).status === 400);
  check("nor change their own role", (await setRole("EDITOR", arjun)).status === 400);
  check("nor delete the document", (await arjun.call(path, { method: "DELETE" })).status === 403);

  const room = await arjun.call(`${path}/live`);
  if (room.body) {
    check("people get a ticket to the live room", room.body.room === `${created.body.id}.${mine.origin}` && room.body.ticket.split(".").length === 3, room.text);
  } else console.log(" skip  live room (no live server is configured)");
  check("a stranger gets no ticket", (await visitor.call(`${path}/live`)).status === 401);

  await maya.call(`${path}/shares/${arjunId}`, { method: "DELETE" });
  if (canStore) check("and covers images too", (await arjun.call(imagePath, { headers: { "if-none-match": `"${imageId}"` } })).status === 404);
  check("removed access takes effect at once", (await theirs.save()).status === 404 && (await arjun.call(`${path}/live`)).status === 404);

  const upload = async (name, content) => {
    const form = new FormData();
    form.set("file", new File([content], name));
    return maya.call("/api/documents/import", { method: "POST", body: form });
  };
  const imported = await upload("Plan ✓.md", "# Plan\n\n- one\n- two\n");
  check("import Markdown", imported.status === 201, imported.text);
  if (imported.body?.id) {
    const importedPath = `/api/documents/${imported.body.id}`;
    made.push(importedPath);
    const { body } = await maya.call(importedPath);
    const { content } = (await openPage(maya, importedPath)).content();
    check("it opens with a heading and a list", body.title === "Plan ✓" && content[0].type === "heading" && content[1].type === "bulletList");
    const source = await maya.call(`${importedPath}/source`);
    if (body.hasSourceFile) check("the original downloads unchanged", source.text === "# Plan\n\n- one\n- two\n", source.status);
    else console.log(" skip  original file download (R2 is not configured)");
  }
  check("a wrong file type is refused", (await upload("photo.png", "x")).status === 422);

  const setting = (autosaveMinutes) => maya.call("/api/account/settings", { method: "PATCH", json: { autosaveMinutes } });
  check("autosave over 30 minutes is refused", (await setting(31)).status === 400);
  check("autosave of 30 minutes is accepted", (await setting(30)).status === 200);
  await setting(5);
} finally {
  for (const item of made) {
    check(`clean up ${item}`, (await maya.call(item, { method: "DELETE" })).status === 204);
  }
}

console.log(failures ? `\n${failures} failed` : "\nAll good");
process.exitCode = failures ? 1 : 0;

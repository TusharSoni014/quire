# Architecture note

## What I prioritised

One promise, and everything built around it: **you never lose your writing, and nobody's changes overwrite someone else's.** Saving came first. Live editing was then built on top of it, so a problem with the live part can never cost anyone their text.

## Shape

```
Browser                          Next.js on Vercel              Services
Tiptap + Yjs ── Zustand ───┐
IndexedDB draft            ├─ React Query ─► API routes ─► Prisma ─► Neon Postgres
Pages and dialogs ─────────┘                    ├───────────────► Cloudflare R2
      ▲                                         ├───────────────► SMTP, Google
      │ WebSocket                               ▼ access changed
      └──────────────────────► Hono + Hocuspocus on Render
                               (memory only, no database)
```

There are two programs. The **app** holds the pages, the API and every rule about access. The **live server** passes edits, carets and pointers between open pages, and stores nothing. If it is down, writing, saving, comments and history all work as before.

They are separate because they need different homes. The app suits short requests. The live server has to stay up and keep everyone in one document on the same machine.

## Data

| Table | Purpose |
| --- | --- |
| `User`, `Account`, `EmailVerification` | Sign-in. Confirmation tokens are stored as hashes |
| `Document` | Title, content as JSON, the merge state, a `version` number, the owner, and the imported file's key |
| `DocumentShare` | One row per person and document: `VIEWER`, `COMMENTER`, `EDITOR` or `MANAGER` |
| `DocumentVersion` | The content after each save, with who saved it |
| `Comment` | Threads, replies, and which words they are about |

Pictures are not in the database. The text holds an id for each one, and the file is in R2 under its document, behind the same access check.

Content is kept as the editor's own JSON, never HTML. The server checks it against the same schema the editor uses and refuses anything else, so there is no stored HTML to sanitise.

## Decisions

**Merging happens on save, not only live.** Each document has a Yjs state beside its JSON. A save sends the state, and the server merges it with what is stored. Two people who were both offline can save one after the other, and both texts are there. The JSON is worked out from the merged state, so reading, searching and exporting never need Yjs.

**The database settles races.** A merged save is written only if the `version` is still the one that was read. If not, the server reads again and merges again.

**The live server knows nothing it doesn't need.** The app gives a page a signed ticket that is valid for two minutes, for one document and one level of access. The live server checks the ticket and drops edits from people who may only read. When access changes, the app tells it to close that person's connection. The page asks for a new ticket and gets the new rights.

**State is explicit.** A document is `saved`, `dirty`, `saving`, `failed`, `conflict` or `locked`. A connection is `off`, `starting`, `joining`, `live` or `waiting`. Each is one value and never a mix of flags, and the status line, the warnings and autosave all read it.

**Local drafts cover the gap between saves.** Edits and pictures reach IndexedDB within half a second. Drafts are stored per person, so a shared computer doesn't show someone else's text.

**Comments point at letters, not positions.** A comment remembers its first and last letter in the Yjs text, so it stays on the same words while others write around it. The colour is drawn on top of the page, so people who may only comment never change the document.

**Permissions live in one function.** Every document route calls `requireAccess(document, user, action)`. A document you can't see answers `404`, the same as one that doesn't exist, so ids can't be probed.

**PDF goes through the browser's print window.** It costs nothing on the server, handles every language, and the text can be selected. The price is one more click for "Save as PDF".

**Hocuspocus over the alternatives.** I compared PartyKit, Y-Sweet, `y-websocket-server` and Hocuspocus. Hocuspocus is MIT licensed, actively maintained, and can run behind Hono on any Node host.

## Known limits

- One live server. More than one would need Redis or sticky routing.
- There are comments, but no suggestion mode.
- A picture removed from the text stays in storage until its document is deleted, because an older version may still show it.
- Pictures inside imported files are left out, and Quire says how many.
- You can only share with someone who already has a confirmed account.
- There is no password reset, and sign-in attempts aren't rate limited.
- Deleting is permanent.

## With 2 to 4 more hours

1. Email invitations for people without an account.
2. Password reset and rate limiting on sign-in.
3. Suggestion mode, using the comment positions that are already there.
4. Pictures from imported Word files.

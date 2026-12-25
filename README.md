# Quire

A document editor for writing with other people. See each other type, leave comments, go back to any earlier version, and never lose a word.

**Live app:** https://my-quire.vercel.app

https://github.com/user-attachments/assets/b2b97dbe-bd8c-4a1f-ac43-33fd4134a974

Built with Next.js, Tiptap, Yjs, Hono, Prisma on Neon Postgres, NextAuth, React Query, Zustand, shadcn/ui and Cloudflare R2.

## What it does

- **Documents:** create, rename, edit, save, reopen and delete.
- **Formatting:** bold, italic, underline, strikethrough, three heading sizes, bulleted and numbered lists, quotes, undo and redo. Links from the toolbar or Ctrl+K, and web addresses become links as you type.
- **Pictures:** paste them, drop them on the page, or pick a file. They appear at once and upload when you save. Large photos are made smaller first.
- **Writing together:** everyone's text, carets, selections and mouse pointers are visible as they move. Click someone's face to go to where they are.
- **Comments:** select some text to start a thread, then reply, resolve or delete. The highlight stays on the same words while the text around it changes.
- **Version history:** a version is kept with every save. Look at any of them and bring one back.
- **Import:** `.docx`, `.md` and `.txt`, up to 4 MB. The file becomes a new, editable document.
- **Export:** PDF, Word (`.docx`) and Markdown, pictures included.
- **Sharing:** add people by email, with one of the roles below. A change applies at once, even to a page they already have open.
- **Saving:** autosave every 5 minutes, adjustable from 1 to 30 with a slider, plus a Save button and Ctrl+S. Between saves, every change is kept in the browser, so a closed tab costs nothing.
- **Leaving:** Quire asks before you leave with unsaved work.
- **Accounts:** email and password with a confirmation link, or Google.

| Role | Read, export | Comment | Edit, rename, history | Change who has access | Delete |
| --- | --- | --- | --- | --- | --- |
| Can view | yes | | | | |
| Can comment | yes | yes | | | |
| Can edit | yes | yes | yes | | |
| Can manage | yes | yes | yes | yes | |
| Owner | yes | yes | yes | yes | yes |

## Run it locally

You need Node.js 22 or newer and a Postgres database. The free tier of [Neon](https://neon.com) is enough.

```bash
npm install
cp .env.example .env.local   # then fill in DATABASE_URL, NEXTAUTH_SECRET and DEMO_PASSWORD
npm run db:deploy            # creates the tables
npm run db:seed              # adds two demo accounts
npm run dev                  # http://localhost:3000
```

For live editing, set `LIVE_SECRET` in `.env.local` too, then start the app and the live server together:

```bash
npm run dev:all              # the app on port 3000, the live server on port 4000
```

Or keep `npm run dev` running and start only the live server in another terminal:

```bash
npm run dev:live             # installs what it needs, then http://localhost:4000
```

`npm run build:live` and `npm run start:live` build and run it the way Render does. All of these read the one `.env.local`.

Everything below the first block of `.env.example` is optional:

| Not set | What happens |
| --- | --- |
| Google keys | The Google button is hidden |
| SMTP | The confirmation link is printed in the terminal (development only) |
| Cloudflare R2 | Pictures are turned off. Imports work, but the original file isn't kept for download |
| `LIVE_URL`, `LIVE_SECRET` | No live view of other people. Saves made at the same time are still merged |

### Demo accounts

`npm run db:seed` creates two confirmed accounts that already share documents with each other. Both use the `DEMO_PASSWORD` you chose.

| Email | Owns | Shared with them |
| --- | --- | --- |
| `maya@example.com` | Team offsite plan | Interview notes (can view) |
| `arjun@example.com` | Interview notes | Team offsite plan (can edit) |

To see both sides at once, open `localhost:3000` as one person and `127.0.0.1:3000` as the other, or use a private window. For live editing at both addresses, both must be in `APP_ORIGINS` in `.env.local`, as they are in `.env.example`.

## Checks

```bash
npm test                     # saving, merging, permissions, comments, import, export, pictures
npm run typecheck
npm run lint
npm run check:api            # walks the running API as two people; needs `npm run dev` and the seed
cd server && npm test        # the live server, with real connections
```

## Deploy

**The app, on Vercel.** It is built on your own machine and uploaded, so no build runs in the cloud.

```bash
vercel link
vercel pull --environment=production
npm run db:deploy                      # with the production DATABASE_URL
wsl bash scripts/deploy.sh --deploy    # on macOS or Linux, leave out "wsl"
```

Set the variables from `.env.example` in the Vercel project first. `NEXTAUTH_URL` is the live address, and `<live address>/api/auth/callback/google` must be listed as a redirect URI in Google Cloud. `vercel link` may rewrite `.env.local`, so keep a copy.

**The live server, on Render.** In Render, choose *New > Blueprint* and this repository. It reads [`render.yaml`](render.yaml) and asks for two values:

- `LIVE_SECRET`: a long random string, the same one as in Vercel
- `APP_ORIGINS`: the address of the app, without a slash at the end

Then set `LIVE_URL` in Vercel to `wss://<your service>.onrender.com/live` and deploy the app again.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/app` | Pages and API routes |
| `src/lib/permissions.ts` | Who can do what, in one place |
| `src/lib/editor` | The save state machine, merging, drafts, comment positions and the document schema |
| `src/lib/live`, `src/hooks/use-live.ts` | The app's side of live editing |
| `src/lib/export`, `src/lib/import-file.ts` | Files going out and coming in |
| `src/components/editor`, `src/components/comments` | The editor screen |
| `server` | The live server: Hono, with a WebSocket for each open page |
| `prisma` | Database schema, migrations and demo data |
| `tests`, `server/tests` | Unit tests and the API check |

More detail: [architecture note](docs/architecture.md) and [AI workflow note](docs/ai-workflow.md).

## Licence

[MIT](LICENSE). Use it, change it, or build something else from it.

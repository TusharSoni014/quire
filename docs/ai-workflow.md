# AI workflow note

## Tools

- **Claude Code** (Claude Opus 5.6) in the desktop app: planning, code, tests and docs.
- **Its built-in browser**: clicking through the running app and taking screenshots, with two people signed in side by side.

## How I worked

I read the brief with the assistant, settled scope and stack, and then had it build in slices: data and API, sign-in, editor, saving, sharing, import. After using the first version I asked for a second round: pictures, a bolder look, live editing, comments, history, roles and export. I made the product and stack decisions. The assistant proposed options, wrote most of the code and ran the checks.

## Where it saved time

- Boilerplate: Prisma schema, NextAuth setup, API routes and form handling.
- Listing edge cases before coding: a tab closing mid-edit, access removed while typing, a save whose reply never arrives, a damaged Word file.
- Comparing open-source options for live editing before writing any of it. It looked at PartyKit, Y-Sweet, `y-websocket-server` and Hocuspocus.
- A script that walks the API as two different people, which would be slow to do by hand after each change.

## What I changed or rejected

| Suggested | What happened instead |
| --- | --- |
| Drizzle as the database layer | Prisma on Neon |
| Magic links for email sign-in | Email and password with confirmation, because a reviewer can't open a demo account's inbox |
| A fixed autosave | Every 5 minutes by default, changed with a slider up to 30, plus a copy in the browser and a warning before leaving |
| Menus that open on click | Menus that open when you point at them |
| A plain, minimal look | I found it too simple and asked for something bolder. That became the cloth-bound books |
| A coloured, stitched strip beside the page you write on | Removed. The editing page is only white paper |
| Live editing that connects silently | A message for each step, such as "Starting the live server…" and "Joining the document…" |

## What review and testing caught in the generated code

- **Opening a document marked it as unsaved.** The editor quietly added an empty line after a final list. All tests passed at the time; it only showed in the browser. It is fixed and has a test that fails without the fix.
- **Comments missed the last letter.** The highlight on "Before we go" stopped at "Before we g". It showed as soon as two people tried it. It is fixed, and tests now cover the first and last letter.
- **Removing someone didn't disconnect them.** The library's own close call ended the session without a new connection being made, so the page never learned its new rights. The live server now closes the whole connection.
- **File > Rename typed into the document.** The closing menu took the focus back from the title. Menu actions now run after the menu has closed.
- **The live server would not have started in production.** One package was listed as a development tool only. Checking the package list before deploying caught it.

## How it was checked

- **Unit tests** for permissions, save states, merging, draft recovery, comments, import, export, pictures and the editor.
- **Tests of the live server** over real connections: who gets in, who can write, and what happens when access changes.
- **An API check** with two signed-in people: viewers can't edit, editors can't share or delete, strangers get `404`, saves made at the same moment are merged, and removed access stops at once.
- **In the running app**, with the assistant driving a real browser as two people: typing together, carets and pointers, both writing while disconnected, comments and replies, restoring a version, changing a role while the page is open, all three exports, draft recovery and the leave warning. Also the layout at phone size.
- Type checking and linting.

Passing tests were not enough on their own. Three of the five problems above were visible only when using the app.

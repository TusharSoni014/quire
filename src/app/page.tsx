import { CheckIcon, CircleDashedIcon, CodeIcon, Loader2Icon, MousePointer2Icon, UsersIcon } from "lucide-react";
import Link from "next/link";

import { Book, Stitches } from "@/components/book";
import { Seam } from "@/components/landing/seam";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import type { Cloth } from "@/lib/cloth";
import type { PreviewLine } from "@/lib/editor/preview";
import { getSessionUserId } from "@/lib/session";
import { SOURCE_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

/** The parts of Quire, in the order you meet them. */
const COLOPHON = [
  {
    title: "What you see",
    parts: [
      ["Next.js 16 and React 19", "The pages, the routing and the API, in one TypeScript project."],
      ["Tailwind CSS 4 and shadcn/ui", "Buttons, menus and dialogs, restyled as paper, cloth and thread."],
      ["Tiptap", "The editor. The same rules that shape a page here check every save on the server."],
    ],
  },
  {
    title: "What remembers",
    parts: [
      ["Yjs", "Merges what several people write at the same time, letter by letter."],
      ["Zustand", "Knows where the open document stands: unsaved, saving, saved, and who else is in it."],
      ["TanStack Query", "Opens documents from memory and reads them again only after something changed."],
      ["IndexedDB", "Holds unsaved text and pictures in your browser, so a closed tab costs nothing."],
    ],
  },
  {
    title: "Where it's kept",
    parts: [
      ["Neon Postgres and Prisma 7", "Accounts, documents, comments, and every earlier version."],
      ["Cloudflare R2", "Pictures and imported files, in a private bucket behind the same access check."],
      ["NextAuth", "Sign in with Google, or with an email and password after confirming the address."],
    ],
  },
  {
    title: "How it's run",
    parts: [
      ["Hono and Hocuspocus", "The live server. It passes edits, carets and pointers between open pages, and stores nothing."],
      ["Vercel and Render", "Vercel serves the site and its API. Render runs the live server, which has to stay awake."],
      ["Vitest", "Tests the parts where a mistake would lose someone's words: saving, merging, sharing, files."],
      ["TypeScript and Zod", "Every request is checked for its shape before it gets near the database."],
    ],
  },
] satisfies { title: string; parts: [string, string][] }[];

const PILE: { cloth: Cloth; title: string; note: string; preview: PreviewLine[]; className: string }[] = [
  {
    cloth: "marigold",
    title: "Kitchen rota",
    note: "Shared with 4",
    className: "pile-left",
    preview: [
      { kind: "heading", text: "Kitchen rota" },
      { kind: "item", text: "Ines, Monday" },
      { kind: "item", text: "Omar, Wednesday" },
      { kind: "item", text: "Everyone, Sunday" },
    ],
  },
  {
    cloth: "tomato",
    title: "Letter to the council",
    note: "Edited yesterday",
    className: "pile-right",
    preview: [
      { kind: "heading", text: "Letter to the council" },
      { kind: "text", text: "We are writing about the river path, which has been closed since the storm in October." },
      { kind: "text", text: "Forty of us use it every day." },
    ],
  },
  {
    cloth: "bottle",
    title: "Spring field notes",
    note: "Edited just now",
    className: "pile-top",
    preview: [
      { kind: "heading", text: "Spring field notes" },
      { kind: "text", text: "The river path is open again. Three new beds went in by the south wall." },
      { kind: "image", text: "" },
      { kind: "item", text: "Move the ferns to shade" },
      { kind: "item", text: "Ask Ines about the pump" },
    ],
  },
];

export default async function LandingPage() {
  const signedIn = Boolean(await getSessionUserId());
  const start = signedIn ? { href: "/documents", label: "Open my documents" } : { href: "/signup", label: "Start writing" };

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <div className="bg-lilac">
        <header className="mx-auto flex h-20 w-full max-w-7xl items-center justify-between px-5 sm:px-10">
          <Logo />
          <nav className="flex items-center gap-1 sm:gap-2">
            <Button asChild variant="ghost" className="hidden h-10 px-4 hover:bg-background/50 sm:inline-flex">
              <a href={SOURCE_URL}>Source</a>
            </Button>
            {signedIn ? null : (
              <Button asChild variant="ghost" className="h-10 px-4 hover:bg-background/50">
                <Link href="/login">Sign in</Link>
              </Button>
            )}
            <Button asChild className="h-10 rounded-full px-5">
              <Link href={start.href}>{signedIn ? "My documents" : "Create account"}</Link>
            </Button>
          </nav>
        </header>

        <section className="mx-auto grid max-w-7xl gap-x-10 px-5 pt-10 sm:px-10 lg:min-h-[calc(100dvh-5rem)] lg:grid-cols-[1.15fr_1fr] lg:items-center lg:pt-0 lg:pb-16">
          <div>
            <h1 className="font-heading text-[clamp(3.25rem,8.6vw,7.75rem)] leading-[0.88] font-extrabold tracking-[-0.045em] text-primary">
              Loose pages, sewn together
            </h1>
            <p className="mt-8 max-w-lg text-xl leading-relaxed text-pretty">
              Quire is a document editor for writing with other people. See each other type, talk about it
              in the margin, and go back to any earlier version. The source is open.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Button asChild className="h-13 rounded-full px-8 text-lg">
                <Link href={start.href}>{start.label}</Link>
              </Button>
              <Button asChild variant="outline" className="h-13 rounded-full border-primary bg-transparent px-7 text-lg hover:bg-background/50">
                <a href={SOURCE_URL}>
                  <CodeIcon className="size-5" /> Read the source
                </a>
              </Button>
            </div>
          </div>

          <div className="pile">
            {PILE.map(({ className, ...book }) => (
              <div key={book.title} className={cn("opens-book", className)}>
                <Book {...book} />
              </div>
            ))}
          </div>
        </section>
      </div>

      <main>
        {/* The thread ends with this block, so the needle comes to rest in the gap above the next heading. */}
        <div className="relative">
          <Seam />

          <Spread
            title="Write in the same place at once"
            text="Everyone's words arrive as they are typed, with a name on each caret and each pointer. Press someone's face to go to where they are. If the connection drops, keep writing: both texts are merged when it's back."
            field="bg-[#94c9f5]"
          >
            <LiveScene />
          </Spread>

          <Spread
            title="Close the tab. It's fine."
            text="Half a second after you stop typing, your words are stored in your browser. They go to Quire when you press Save, or by themselves as often as you choose, from every minute to every half hour."
            field="bg-canvas"
            isFlipped
          >
            <SavingScene />
          </Spread>

          <Spread
            title="Paste a picture and keep writing"
            text="Drop in a photo, paste a screenshot, or pick a file. It appears at once and uploads when you save. Large photos are made smaller on the way, and only people with access to the document can see them."
            field="bg-[#f6b4c6]"
          >
            <PictureScene />
          </Spread>

          <Spread
            title="Share with an email address"
            text="Decide who can read, who can comment, who can edit, and who can invite others. Change your mind at any time, and a page that is already open follows at once."
            field="bg-[#f8be48]"
            isFlipped
          >
            <SharingScene />
          </Spread>

          <Spread
            title="Talk in the margin"
            text="Select a few words and leave a comment. It stays with those words while the text around it changes, until someone resolves it. Every save is kept as a version, so an earlier page is never far away."
            field="bg-[#bdabf7]"
          >
            <CommentScene />
          </Spread>

          <Spread
            title="Bring files in, take files out"
            text="Start from a Word, Markdown or plain text file up to 4 MB. When you're done, export to PDF, Word or Markdown, with the pictures. Nothing you write here is stuck here."
            field="bg-[#94c9f5]"
            isFlipped
          >
            <ImportScene />
          </Spread>

          <section className="relative bg-primary text-primary-foreground" id="colophon">
            <div className="mx-auto max-w-7xl pt-20 pr-5 pl-16 sm:pr-10 sm:pl-24 lg:px-10 lg:pt-32">
              <div className="lg:grid lg:grid-cols-2 lg:gap-x-36">
                <h2 className="font-heading text-5xl leading-[0.95] font-extrabold tracking-[-0.035em] text-lilac sm:text-7xl">
                  Colophon
                </h2>
                <p className="mt-6 max-w-md text-lg leading-relaxed text-pretty lg:mt-2">
                  The last page of a book often says how it was made: the paper, the type, the press. This
                  is what Quire is made of.
                </p>
              </div>
              <div className="mt-16 grid gap-x-36 gap-y-16 lg:mt-24 lg:grid-cols-2 lg:gap-y-24">
                {COLOPHON.map((group) => (
                  <div key={group.title}>
                    <h3 className="text-lg text-lilac">{group.title}</h3>
                    <dl className="mt-5 grid gap-7">
                      {group.parts.map(([name, job]) => (
                        <div key={name}>
                          <dt className="font-heading text-2xl leading-tight font-bold tracking-tight sm:text-3xl">{name}</dt>
                          <dd className="mt-1.5 max-w-md leading-relaxed text-pretty text-primary-foreground/80">{job}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
        <div className="-mt-px bg-primary text-primary-foreground">
          <div className="mx-auto max-w-7xl pt-28 pr-5 pb-20 pl-16 sm:pr-10 sm:pl-24 lg:px-10 lg:py-32">
            <SavePath />
          </div>
        </div>
      </main>

      <section className="bg-thread text-white" data-cloth="tomato">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-5 py-20 sm:px-10 lg:grid-cols-2 lg:items-end lg:gap-x-36 lg:py-28">
          <div>
            <h2 className="font-heading text-5xl leading-[0.95] font-extrabold tracking-[-0.035em] text-balance sm:text-7xl">
              Take it apart
            </h2>
            <p className="mt-6 max-w-md text-xl leading-relaxed font-medium text-pretty">
              Quire is open source under the MIT licence. Use it, change it, or build something else
              from the pieces. You don&apos;t have to ask.
            </p>
          </div>
          <div>
            <pre className="overflow-x-auto rounded-lg bg-foreground px-5 py-5 font-mono text-sm leading-loose text-white">
              <code>{`git clone ${SOURCE_URL}\ncd quire\nnpm install`}</code>
            </pre>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button asChild className="h-12 rounded-full bg-white px-7 text-base text-foreground hover:bg-lilac">
                <a href={SOURCE_URL}>See it on GitHub</a>
              </Button>
              <Button asChild className="h-12 rounded-full border-white bg-transparent px-7 text-base hover:bg-white hover:text-foreground">
                <Link href={start.href}>{start.label}</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <footer className="bg-lilac">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-10 gap-y-4 px-5 py-8 sm:px-10">
          <p className="max-w-lg leading-relaxed text-pretty">
            A quire is a small stack of folded sheets. Sew a few together and you have a book.
          </p>
          <nav className="flex gap-6 font-medium">
            {[
              ["Source", SOURCE_URL],
              ["Privacy", "/privacy"],
            ].map(([label, href]) => (
              <Link
                key={label}
                href={href}
                className="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}

/** Two facing pages, with the thread running down the fold between them. */
function Spread({
  title,
  text,
  field,
  isFlipped,
  children,
}: {
  title: string;
  text: string;
  /** Background of the page that shows it. */
  field: string;
  isFlipped?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="grid lg:min-h-[44rem] lg:grid-cols-2">
      <div className={cn("flex items-center py-16 pr-5 pl-16 sm:pr-10 sm:pl-24 lg:px-[max(4.5rem,8vw)] lg:py-24", isFlipped && "lg:order-last")}>
        <div className="max-w-lg">
          <h2 className="font-heading text-4xl leading-[0.98] font-extrabold tracking-[-0.03em] text-balance text-primary sm:text-6xl">
            {title}
          </h2>
          <p className="mt-6 text-lg leading-relaxed text-pretty">{text}</p>
        </div>
      </div>
      <div className={cn("flex items-center py-16 pr-5 pl-16 sm:pr-10 sm:pl-24 lg:px-[max(4.5rem,8vw)] lg:py-24", field)}>
        <div aria-hidden="true" className="w-full max-w-lg">
          {children}
        </div>
      </div>
    </section>
  );
}

const STEPS = [
  { icon: CircleDashedIcon, status: "Unsaved, kept in this browser", when: "While you write" },
  { icon: Loader2Icon, status: "Uploading 2 images…", when: "When it saves" },
  { icon: CheckIcon, status: "Saved", when: "A moment later" },
];

/** The three things the status line in the editor says, in order. */
function SavingScene() {
  return (
    <ol className="grid gap-4">
      {STEPS.map(({ icon: Icon, status, when }) => (
        <li key={status}>
          <span className="text-muted-foreground">{when}</span>
          <span className="mt-1.5 flex w-fit items-center gap-3 rounded-full bg-background py-3.5 pr-7 pl-5 text-lg font-medium sm:text-xl">
            <Icon className="size-5 text-primary" /> {status}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Sheet({ cloth, children }: { cloth: Cloth; children: React.ReactNode }) {
  return (
    <div data-cloth={cloth} className="relative rounded-r-lg rounded-l-sm bg-background py-8 pr-7 pl-14 sm:py-10 sm:pr-10 sm:pl-18">
      <span className="absolute inset-y-0 left-0 flex w-7 justify-center rounded-l-sm bg-(--cloth) py-2">
        <Stitches />
      </span>
      {children}
    </div>
  );
}

function PictureScene() {
  return (
    <Sheet cloth="bottle">
      <div className="quire-page">
        <p>The river path is open again.</p>
        <div className="quire-image">
          <svg viewBox="0 0 400 230" className="block w-full">
            <rect width="400" height="230" fill="#f8be48" />
            <circle cx="296" cy="74" r="36" fill="#f0442b" />
            <path d="M0 138c70-44 130-40 200-6s130 26 200-10v108H0Z" fill="#0d4a39" />
            <path d="M0 184c90-28 170-22 236 2 58 21 112 20 164 4v40H0Z" fill="#bdabf7" />
          </svg>
          <div className="quire-image-status">
            <Loader2Icon /> Uploading 64%
            <span className="quire-image-progress w-full" style={{ transform: "scaleX(0.64)" }} />
          </div>
        </div>
        <p>
          Three new beds went in by the south wall
          <span className="ml-0.5 inline-block h-5 w-0.5 translate-y-1 bg-thread" />
        </p>
      </div>
    </Sheet>
  );
}

const PEOPLE = [
  { initials: "YO", name: "You", role: "Owner" },
  { initials: "IM", name: "Ines Marsh", role: "Can manage" },
  { initials: "OB", name: "Omar Bello", role: "Can edit" },
  { initials: "TK", name: "Tove Kent", role: "Can comment" },
];

const INES = "#c4321a";
const OMAR = "#3a4fc4";

/** The caret someone else has in the text, with their name on it. */
function Caret({ name, colour }: { name: string; colour: string }) {
  return (
    <span className="relative">
      <span className="absolute -top-0.5 left-0 h-6 w-0.5" style={{ background: colour }} />
      <span
        className="absolute -top-6 left-0 rounded-t-sm rounded-br-sm px-1.5 py-0.5 font-sans text-xs leading-tight font-medium whitespace-nowrap text-white"
        style={{ background: colour }}
      >
        {name}
      </span>
    </span>
  );
}

function LiveScene() {
  return (
    <div className="relative rounded-lg bg-background px-7 pt-10 pb-20 sm:px-12 sm:pt-14">
      <div className="quire-page">
        <h2>Kitchen rota</h2>
        <p>
          Ines cooks on Monday
          <Caret name="Ines" colour={INES} />
        </p>
        <p>
          Omar takes Wednesday
          <Caret name="Omar" colour={OMAR} />
        </p>
      </div>
      <span className="absolute right-10 bottom-7 sm:right-16">
        <MousePointer2Icon className="size-5" style={{ color: OMAR, fill: OMAR }} />
        <span className="ml-4 block rounded-full px-3 py-1 text-sm font-medium text-white" style={{ background: OMAR }}>
          Omar
        </span>
      </span>
    </div>
  );
}

function CommentScene() {
  return (
    <div className="grid gap-4">
      <div className="rounded-lg bg-background px-7 py-8 sm:px-12 sm:py-10">
        <div className="quire-page">
          <p>
            The river path is open again. <span className="comment-mark is-active">Three new beds</span> went in by the
            south wall.
          </p>
        </div>
      </div>
      <div className="ml-10 grid gap-4 rounded-lg border-2 border-primary bg-background p-5 sm:ml-24">
        {[
          ["IM", "Ines Marsh", "Wasn't it four?"],
          ["OB", "Omar Bello", "Four if you count the ferns."],
        ].map(([initials, name, words]) => (
          <div key={name} className="flex gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-lilac text-xs font-semibold text-primary">
              {initials}
            </span>
            <p className="leading-snug">
              <span className="block font-medium">{name}</span>
              {words}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function SharingScene() {
  return (
    <div className="rounded-lg bg-background p-6 sm:p-8">
      <p className="flex items-center gap-2.5 font-heading text-2xl font-bold tracking-tight">
        <UsersIcon className="size-5" /> Kitchen rota
      </p>
      <ul className="mt-6 grid gap-5">
        {PEOPLE.map((person) => (
          <li key={person.name} className="flex items-center gap-3 sm:gap-4 sm:text-lg">
            <span className="flex size-11 items-center justify-center rounded-full bg-lilac text-sm font-semibold text-primary">
              {person.initials}
            </span>
            <span className="flex-1 font-medium">{person.name}</span>
            <span className="text-sm text-muted-foreground sm:text-base">{person.role}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ImportScene() {
  return (
    <div>
      <div className="flex flex-wrap gap-2.5">
        {["Report.docx", "Notes.md", "List.txt"].map((name) => (
          <span key={name} className="rounded-full bg-primary px-5 py-2.5 text-base font-medium text-primary-foreground">
            {name}
          </span>
        ))}
      </div>
      <div className="mt-5">
        <Sheet cloth="marigold">
          <div className="quire-page">
            <p className="text-2xl leading-tight font-bold">Report</p>
            <p>
              Everything has <strong>come across</strong>, with its headings, <em>its emphasis</em> and
              its lists.
            </p>
            <ul>
              <li>What we planned</li>
              <li>What we did</li>
              <li>What it cost</li>
            </ul>
          </div>
        </Sheet>
      </div>
    </div>
  );
}

const PATH = [
  ["Your browser", "Keeps a copy, uploads new pictures first, then sends what you changed."],
  ["The API on Vercel", "Checks who you are, what you may do, and that the page is one the editor can open."],
  ["Neon and R2", "Your changes are merged with everyone else's and stored in Postgres. R2 holds the pictures."],
];

function SavePath() {
  return (
    <div>
      <h3 className="font-heading text-3xl font-bold tracking-tight text-lilac sm:text-4xl">What happens when you press Save</h3>
      <ol className="mt-8 grid gap-4 md:grid-cols-3 md:gap-0">
        {PATH.map(([place, job], index) => (
          <li key={place} className={cn("relative rounded-lg bg-background p-6 text-foreground md:rounded-none md:p-8 md:first:rounded-l-lg md:last:rounded-r-lg", index > 0 && "md:pl-12")}>
            {index > 0 ? (
              <span className="absolute inset-y-0 left-0 hidden w-4 -translate-x-1/2 justify-center py-2 md:flex">
                <Stitches />
              </span>
            ) : null}
            <span className="font-heading text-xl font-bold">
              {index + 1}. {place}
            </span>
            <span className="mt-2 block leading-relaxed text-pretty text-muted-foreground">{job}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

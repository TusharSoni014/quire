import type { Metadata } from "next";
import Link from "next/link";

import { Logo } from "@/components/logo";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Quire stores, where it's kept, and who can see it.",
};

const SECTIONS = [
  {
    title: "What Quire stores",
    items: [
      "Your name and email address. If you sign up with a password, only a scrambled version of it is stored.",
      "If you use Google: your name, email address, profile picture and the sign-in details Google sends. Quire doesn't ask for access to your Gmail, Drive or contacts.",
      "Your documents, with their pictures, comments and earlier versions. Also the files you import, and who you share them with.",
    ],
  },
  {
    title: "What stays in your browser",
    items: [
      "Unsaved text and pictures, so they survive a closed tab. They stay there until you save or discard them.",
      "A cookie that keeps you signed in. There are no advertising or tracking cookies.",
    ],
  },
  {
    title: "Who can see it",
    items: [
      "Only you and the people you share a document with can open it in Quire.",
      "While others have the same document open, they see your name, your picture, where you are writing, and your mouse pointer on the page.",
      "Quire runs on Vercel, with its database at Neon, and pictures and imported files at Cloudflare. A server at Render passes changes between open pages and doesn't store them. They process your data to run the app. It isn't sold, or used for advertising.",
    ],
  },
  {
    title: "Deleting your data",
    items: [
      "Deleting a document removes it for everyone, along with its pictures, comments, earlier versions and the file it was imported from.",
      "A picture you take out of the text is deleted with its document, because an earlier version may still show it.",
      "There's no way to delete a whole account in the app yet.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-18 w-full max-w-6xl items-center px-5 sm:px-8">
        <Link href="/" className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
          <Logo />
        </Link>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-10 pb-20 sm:px-8">
        <h1 className="text-3xl font-semibold tracking-tight">Privacy</h1>
        <p className="mt-3 leading-relaxed text-pretty text-muted-foreground">
          Quire is a demo project. Please don&apos;t keep anything sensitive in it.
        </p>
        {SECTIONS.map((section) => (
          <section key={section.title} className="mt-10">
            <h2 className="font-semibold">{section.title}</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-pretty text-muted-foreground">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
        <p className="mt-12 text-sm text-muted-foreground">Last updated 24 December 2026</p>
      </main>
    </div>
  );
}

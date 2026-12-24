/**
 * Demo accounts for reviewers. Safe to run again: it restores the two accounts
 * and their sharing, and leaves existing documents as they are.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import type { JSONContent } from "@tiptap/core";
import { hash } from "bcryptjs";
import { config } from "dotenv";

import { PrismaClient } from "../src/generated/prisma/client";
import { withStrictSsl } from "../src/lib/database-url";

config({ path: [".env.local", ".env"], quiet: true });

// Never written down in the code, because the source is public and the accounts are real.
function demoPassword() {
  const password = process.env.DEMO_PASSWORD;
  if (!password) throw new Error("Set DEMO_PASSWORD in .env.local before seeding.");
  return password;
}

const text = (value: string, ...marks: string[]): JSONContent => ({
  type: "text",
  text: value,
  ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}),
});
const p = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content });
const h = (level: number, value: string): JSONContent => ({
  type: "heading",
  attrs: { level },
  content: [text(value)],
});
const list = (type: "bulletList" | "orderedList", ...items: string[]): JSONContent => ({
  type,
  content: items.map((item) => ({ type: "listItem", content: [p(text(item))] })),
});
const doc = (...content: JSONContent[]) => ({ type: "doc", content });

const plan = doc(
  h(1, "Team offsite plan"),
  p(text("Two days in Jaipur, "), text("14 and 15 March", "bold"), text(". Edit anything you like.")),
  h(2, "Before we go"),
  list("bulletList", "Book the morning train", "Share food preferences", "Pick one topic each"),
  h(2, "First day"),
  list("orderedList", "Check in and lunch", "Planning session", "Dinner in the old city"),
);

const notes = doc(
  h(1, "Interview notes"),
  p(text("Shared with Maya as "), text("view only", "italic"), text(", so she can read but not change it.")),
  p(text("People want to know "), text("where their work is saved", "underline"), text(" more than anything else.")),
);

async function main() {
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: withStrictSsl(process.env.DATABASE_URL ?? "") }),
  });
  try {
    const passwordHash = await hash(demoPassword(), 12);
    const account = (email: string, name: string) =>
      db.user.upsert({
        where: { email },
        create: { email, name, passwordHash, emailVerified: new Date() },
        update: { name, passwordHash, emailVerified: new Date() },
      });
    const maya = await account("maya@example.com", "Maya Rao");
    const arjun = await account("arjun@example.com", "Arjun Shah");

    const shared = [
      { id: "demo-offsite-plan", title: "Team offsite plan", content: plan, owner: maya, reader: arjun, role: "EDITOR" },
      { id: "demo-interview-notes", title: "Interview notes", content: notes, owner: arjun, reader: maya, role: "VIEWER" },
    ] as const;

    for (const { id, title, content, owner, reader, role } of shared) {
      await db.document.upsert({
        where: { id },
        create: { id, title, content, ownerId: owner.id, lastEditedById: owner.id },
        update: {},
      });
      await db.documentShare.upsert({
        where: { documentId_userId: { documentId: id, userId: reader.id } },
        create: { documentId: id, userId: reader.id, role },
        update: { role },
      });
    }
    console.log("Demo accounts ready: maya@example.com and arjun@example.com");
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

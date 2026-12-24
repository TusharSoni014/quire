import "server-only";

import { cache } from "react";
import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

/** Reads the sign-in cookie only. Good for starting other queries without waiting for the person. */
export const getSessionUserId = cache(
  async () => (await getServerSession(authOptions))?.user?.id ?? null,
);

/** The signed-in person, read fresh from the database once per request. */
export const getCurrentUser = cache(async () => {
  const id = await getSessionUserId();
  if (!id) return null;

  return db.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, image: true, autosaveMinutes: true },
  });
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

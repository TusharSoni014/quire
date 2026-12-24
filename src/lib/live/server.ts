import "server-only";

import { SignJWT } from "jose";

import { can, type DocumentRole } from "@/lib/permissions";

const url = process.env.LIVE_URL?.replace(/\/$/, "");
const secret = process.env.LIVE_SECRET;

/** Live editing is optional. Without it, everything else works the same. */
export const live = url && secret ? { url, key: new TextEncoder().encode(secret) } : null;

const sign = (audience: "join" | "access", claims: Record<string, unknown>, lifetime: string) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(lifetime)
    .sign(live!.key);

export const roomFor = (documentId: string, origin: number) => `${documentId}.${origin}`;

/** Lets one person into one room, as what they are allowed to be there. Used at once, so it is short. */
export function joinTicket(
  room: string,
  person: { id: string; name: string | null; email: string; image: string | null },
  role: DocumentRole,
) {
  return sign(
    "join",
    {
      sub: person.id,
      room,
      name: person.name ?? person.email.split("@")[0],
      image: person.image,
      canEdit: can(role, "edit"),
      canComment: can(role, "comment"),
    },
    "2m",
  );
}

/**
 * Tells the live server that someone's access changed. It drops their connection,
 * and coming back takes a new ticket. A failure is only logged: the API already
 * refuses them, and connections are checked again every half hour.
 */
export async function announceAccessChange(documentId: string, userId: string | null) {
  if (!live) return;
  try {
    const response = await fetch(new URL("/access-changed", live.url.replace(/^ws/, "http")), {
      method: "POST",
      headers: { authorization: `Bearer ${await sign("access", { documentId, userId }, "1m")}` },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error(`The live server answered ${response.status}`);
  } catch (error) {
    console.error("Couldn't tell the live server about an access change:", error);
  }
}

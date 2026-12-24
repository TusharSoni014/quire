import { jwtVerify } from "jose";

/** Who is connected, as the app vouched for them. Kept with the connection. */
export type Guest = {
  id: string;
  name: string;
  image: string | null;
  canEdit: boolean;
  canComment: boolean;
};

const verify = (token: string, key: Uint8Array, audience: "join" | "access") =>
  jwtVerify(token, key, { audience, algorithms: ["HS256"] });

/** Reads a ticket for this room. Throws when it is false, too old, or for another room. */
export async function readJoinTicket(token: string, key: Uint8Array, room: string): Promise<Guest> {
  const { payload } = await verify(token, key, "join");
  if (payload.room !== room || !payload.sub) throw new Error("This ticket is for another room.");
  return {
    id: payload.sub,
    name: String(payload.name ?? "").slice(0, 80),
    image: typeof payload.image === "string" ? payload.image : null,
    canEdit: payload.canEdit === true,
    canComment: payload.canComment === true,
  };
}

/** `userId` is null when everyone has to leave, because the document was deleted. */
export async function readAccessChange(token: string, key: Uint8Array) {
  const { payload } = await verify(token, key, "access");
  if (typeof payload.documentId !== "string") throw new Error("No document was named.");
  return {
    documentId: payload.documentId,
    userId: typeof payload.userId === "string" ? payload.userId : null,
  };
}

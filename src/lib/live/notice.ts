/**
 * What people in the same document tell each other through the live server. A
 * notice only says where to look. What it is about is always read from the API,
 * which checks access, so a false one can do no more than cause a check.
 */
export type LiveNotice =
  /** `moment` is what the saved text held, so others know if theirs is saved too. */
  | { what: "saved"; version: number; moment: string }
  | { what: "renamed" }
  | { what: "commented" }
  | { what: "image"; imageId: string }
  /** Where someone's mouse is. It moves too often to travel with the carets. */
  | { what: "pointer"; client: number; at: PointerPlace | null }
  /** Sent by the server when someone's access changed. */
  | { what: "access" };

/**
 * A place on the page that means the same on every screen: which block of text,
 * how far down it, and how far across the page.
 */
export type PointerPlace = { block: number; down: number; across: number };

const isPlace = (value: unknown): value is PointerPlace => {
  const place = value as PointerPlace | null;
  return [place?.block, place?.down, place?.across].every((part) => Number.isFinite(part));
};

export function readNotice(payload: string): LiveNotice | null {
  try {
    const notice = JSON.parse(payload) as Record<string, unknown> | null;
    switch (notice?.what) {
      case "saved":
        return typeof notice.version === "number" && typeof notice.moment === "string"
          ? (notice as LiveNotice)
          : null;
      case "image":
        return typeof notice.imageId === "string" ? (notice as LiveNotice) : null;
      case "pointer":
        return typeof notice.client === "number" && (notice.at === null || isPlace(notice.at))
          ? (notice as LiveNotice)
          : null;
      case "renamed":
      case "commented":
      case "access":
        return { what: notice.what };
      default:
        return null;
    }
  } catch {
    return null;
  }
}

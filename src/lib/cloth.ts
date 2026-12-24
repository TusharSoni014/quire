/** Book cloth. A document keeps one colour for good, on its cover and beside its page. */
export const CLOTHS = ["bottle", "lilac", "marigold", "sky", "tomato", "rose"] as const;
export type Cloth = (typeof CLOTHS)[number];

/** Worked out from the id, so everyone sees the same colour and nothing has to be stored. */
export function clothFor(id: string): Cloth {
  let sum = 0;
  for (const character of id) sum = (sum * 31 + character.charCodeAt(0)) >>> 0;
  return CLOTHS[sum % CLOTHS.length];
}

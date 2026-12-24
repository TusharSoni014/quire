/** Dark enough for white text, and far enough apart to tell people from each other. */
const COLOURS = ["#c2321c", "#1f6fb5", "#7a4fd0", "#0d7a5b", "#b0357a", "#9a5b00", "#3a4fc4", "#5d7300"];

/** The same person has the same colour everywhere. */
export function colourFor(userId: string) {
  let sum = 0;
  for (const character of userId) sum = (sum * 31 + character.charCodeAt(0)) >>> 0;
  return COLOURS[sum % COLOURS.length];
}

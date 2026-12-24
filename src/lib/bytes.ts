/** Bytes as text for JSON, in the browser and on the server. */
export function toBase64(bytes: Uint8Array) {
  let text = "";
  // In pieces, because a function call can't take a million arguments.
  for (let at = 0; at < bytes.length; at += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return btoa(text);
}

/** Throws when the text is not base64. */
export function fromBase64(text: string) {
  return Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
}

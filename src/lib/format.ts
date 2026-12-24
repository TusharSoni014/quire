const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const absolute = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" });

export function formatWhen(iso: string, now = Date.now()) {
  const then = new Date(iso).getTime();
  const minutes = Math.round((then - now) / 60_000);
  if (Math.abs(minutes) < 1) return "just now";
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relative.format(hours, "hour");
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 7) return relative.format(days, "day");
  return absolute.format(then);
}

const exact = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const formatExactly = (iso: string) => exact.format(new Date(iso));

export function formatMinutes(minutes: number) {
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}

export function displayName(person: { name: string | null; email: string }) {
  return person.name || person.email;
}

/** Only paths inside Quire may be used as a "go here after signing in" target. */
export function safeNextPath(next: string | string[] | undefined) {
  if (typeof next !== "string" || !/^\/(?![/\\])/.test(next)) return "/documents";
  return next;
}

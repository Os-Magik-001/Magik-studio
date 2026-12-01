// Days and hours in a page's own time zone. A "day" is always a calendar date, "2026-12-01".

const DAY_MS = 86_400_000;

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function validZone(zone: string | null | undefined): string {
  if (!zone) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return zone;
  } catch {
    return "UTC";
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(zone: string) {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" });
    formatters.set(zone, f);
  }
  return f;
}

// An instant, as that time zone's clock shows it.
export function partsIn(instant: string | number | Date, zone: string) {
  const parts: Record<string, string> = {};
  for (const p of formatter(zone).formatToParts(new Date(instant))) parts[p.type] = p.value;
  const day = `${parts.year}-${parts.month}-${parts.day}`;
  return { day, hour: Number(parts.hour) % 24, minute: Number(parts.minute), weekday: (WEEKDAYS_SHORT as readonly string[]).indexOf(parts.weekday) };
}

export const dayIn = (instant: string | number | Date, zone: string) => partsIn(instant, zone).day;
export const today = (zone: string) => dayIn(Date.now(), zone);

export function addDays(day: string, n: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
export const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

// The `n` days ending on `end`, oldest first.
export function daysEnding(end: string, n: number) {
  return Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));
}

// The instant a wall-clock time is, in a time zone (the hour that doesn't exist when clocks
// jump forward lands on the next one).
export function instantAt(day: string, hour: number, minute: number, zone: string): string {
  const wanted = Date.parse(`${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00Z`);
  let guess = wanted;
  for (let i = 0; i < 3; i++) {
    const p = partsIn(guess, zone);
    const shown = Date.parse(`${p.day}T${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}:00Z`);
    if (shown === wanted) break;
    guess += wanted - shown;
  }
  return new Date(guess).toISOString();
}

// "6 pm", "9:30 am".
export function clock(hour: number, minute = 0) {
  const h = ((hour + 11) % 12) + 1;
  return `${h}${minute ? `:${String(minute).padStart(2, "0")}` : ""} ${hour < 12 ? "am" : "pm"}`;
}

// "Dec 1", for a calendar date.
export function shortDay(day: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

// "America/Toronto" as people say it: "Toronto time".
export function zoneName(zone: string) {
  if (zone === "UTC") return "UTC";
  return `${zone.split("/").pop()!.replaceAll("_", " ")} time`;
}

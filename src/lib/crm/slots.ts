// The times a seller can be booked: their weekly hours, in their own time zone, cut into slots,
// minus the holidays, what their calendar already holds and what is too soon. Pure: the same inputs always
// give the same times, so the public page and the server agree on what is free.

import { isHoliday } from "../holidays.ts";
import { DAYS, type Hours } from "./types.ts";

const PARTS = new Map<string, Intl.DateTimeFormat>();
const formatter = (timeZone: string) => {
  let f = PARTS.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    PARTS.set(timeZone, f);
  }
  return f;
};

export function validZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

// The clock in a zone at an instant, as if it were UTC (to do date arithmetic on it).
function wall(instant: number, timeZone: string): number {
  const p = Object.fromEntries(formatter(timeZone).formatToParts(new Date(instant)).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

// The instant at which a zone's clock shows this date and time.
export function zonedTime(date: string, minutes: number, timeZone: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const asUtc = Date.UTC(y, m - 1, d, 0, minutes);
  // Twice: the first guess can land on the other side of a clock change.
  let instant = asUtc - (wall(asUtc, timeZone) - asUtc);
  instant = asUtc - (wall(instant, timeZone) - instant);
  return instant;
}

// The date in a zone at an instant: "2026-12-11".
export function zonedDate(instant: number, timeZone: string): string {
  return new Date(wall(instant, timeZone)).toISOString().slice(0, 10);
}

const dayOf = (date: string) => DAYS[(new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7];
const addDay = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export type Busy = { start: number; end: number };
export type DaySlots = { date: string; slots: number[] };

// Every free slot, by day (the seller's days), as instants. Slots start every `step` minutes (by
// default one right after the other).
export function freeSlots(input: { hours: Hours; timezone: string; minutes: number; step?: number; noticeHours: number; daysAhead: number; busy: Busy[]; now: number }): DaySlots[] {
  const { hours, timezone, minutes, busy, now } = input;
  const step = input.step && input.step > 0 ? input.step : minutes;
  const earliest = now + input.noticeHours * 3_600_000;
  const length = minutes * 60_000;
  const out: DaySlots[] = [];
  let date = zonedDate(now, timezone);
  for (let i = 0; i <= input.daysAhead; i++, date = addDay(date, 1)) {
    const window = hours[dayOf(date)];
    if (!window || isHoliday(Number(date.slice(5, 7)), Number(date.slice(8, 10)))) continue;
    const slots: number[] = [];
    for (let at = window[0]; at + minutes <= window[1]; at += step) {
      const start = zonedTime(date, at, timezone);
      if (start < earliest) continue;
      if (busy.some((b) => start < b.end && start + length > b.start)) continue;
      slots.push(start);
    }
    if (slots.length) out.push({ date, slots });
  }
  return out;
}

// Whether one start is a real, free slot right now (checked again when someone books it).
export function isFree(start: number, input: Parameters<typeof freeSlots>[0]): boolean {
  return freeSlots(input).some((day) => day.slots.includes(start));
}

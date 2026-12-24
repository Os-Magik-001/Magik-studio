// The calendar of the monthly report: which days a month covers so far, and the days of the month
// before it is compared with. Pure: tested in src/lib/report/month.test.ts.

import { localeOf, type Lang } from "../i18n.ts";

export type Month = {
  // "2026-12"
  key: string;
  from: string;
  // The last day counted: the month's own, or yesterday while it is still running.
  to: string;
  days: number;
  // How many days the whole month has.
  length: number;
  running: boolean;
  // The month before, over the same number of days while this one runs, else all of it.
  before: { key: string; from: string; to: string; days: number };
};

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);

export const isMonth = (v: unknown): v is string => typeof v === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(v);
export const shiftMonth = (key: string, n: number) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
const lengthOf = (key: string) => (at(`${shiftMonth(key, 1)}-01`) - at(`${key}-01`)) / DAY;

// The month a report opens on: in the first week, the one that just ended is what people want.
export const openingMonth = (today: string) => (Number(today.slice(8)) <= 7 ? shiftMonth(today.slice(0, 7), -1) : today.slice(0, 7));

// Null: a month that hasn't had a full day yet.
export function monthOf(key: string, today: string): Month | null {
  const from = `${key}-01`;
  const length = lengthOf(key);
  const running = today.slice(0, 7) === key;
  const days = running ? Number(today.slice(8)) - 1 : length;
  if (at(from) >= at(today)) return null;
  const prev = shiftMonth(key, -1);
  const prevDays = running ? Math.min(days, lengthOf(prev)) : lengthOf(prev);
  return { key, from, to: iso(at(from) + (days - 1) * DAY), days, length, running, before: { key: prev, from: `${prev}-01`, to: iso(at(`${prev}-01`) + (prevDays - 1) * DAY), days: prevDays } };
}

// "December 2026" / "Décembre 2026", and "December" / "décembre" inside a sentence.
export function monthTitle(key: string, lang: Lang) {
  const text = new Intl.DateTimeFormat(localeOf(lang), { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${key}-01T00:00:00Z`));
  return text.charAt(0).toUpperCase() + text.slice(1);
}
export const monthWord = (key: string, lang: Lang) => new Intl.DateTimeFormat(localeOf(lang), { month: "long", timeZone: "UTC" }).format(new Date(`${key}-01T00:00:00Z`));

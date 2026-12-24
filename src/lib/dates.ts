// Date formatting shared by server and client components, in the person's language.

import { localeOf, type Lang } from "@/lib/i18n";

export const PRESETS = {
  date: { dateStyle: "medium" },
  datetime: { dateStyle: "medium", timeStyle: "short" },
  full: { dateStyle: "full", timeStyle: "short" },
  time: { hour: "numeric", minute: "2-digit" },
  day: { weekday: "long", month: "long", day: "numeric" },
  short: { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
  dayMonth: { month: "short", day: "numeric" },
  dayOnly: { day: "numeric" },
  monthOnly: { month: "long" },
  when: { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

export type DatePreset = keyof typeof PRESETS;

export function formatDate(value: string | Date, preset: DatePreset, local: boolean, lang: Lang = "en") {
  const d = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat(localeOf(lang), {
    ...PRESETS[preset],
    ...(local ? {} : { timeZone: "UTC" }),
  }).format(d);
}

// For calendar dates without a time (e.g. a due date): never shift across timezones.
export function formatCalendarDate(isoDate: string, preset: DatePreset = "dayMonth", lang: Lang = "en") {
  return new Intl.DateTimeFormat(localeOf(lang), { ...PRESETS[preset], timeZone: "UTC" }).format(
    new Date(isoDate + "T00:00:00Z"),
  );
}

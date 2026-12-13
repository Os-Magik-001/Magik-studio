"use client";

import { useNow } from "@/components/use-now";
import { useT } from "@/components/i18n";
import { localeOf } from "@/lib/i18n";

// "12 min ago", in the viewer's own time and language; empty until hydrated.
export function Ago({ at }: { at: string }) {
  const now = useNow(30_000);
  const t = useT();
  if (!now) return null;
  const s = Math.max(0, (now.getTime() - new Date(at).getTime()) / 1000);
  if (s < 60) return <>{t("now", "maintenant")}</>;
  if (s < 3600) return <>{Math.floor(s / 60)} min</>;
  if (s < 86_400) return <>{Math.floor(s / 3600)} h</>;
  if (s < 7 * 86_400) return <>{Math.floor(s / 86_400)} {t("d", "j")}</>;
  return <>{new Date(at).toLocaleDateString(localeOf(t.lang), { month: "short", day: "numeric" })}</>;
}

// A Today entry's time: the hour today, the day otherwise.
export function TodayTime({ at, allDay }: { at: string; allDay: boolean }) {
  const now = useNow(60_000);
  const t = useT();
  if (!now) return null;
  const locale = localeOf(t.lang);
  const d = new Date(at);
  const sameDay = d.toDateString() === now.toDateString();
  if (allDay) return <>{sameDay ? t("Today", "Aujourd'hui") : d.toLocaleDateString(locale, { weekday: "short", day: "numeric" })}</>;
  if (sameDay) return <>{d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}</>;
  return <>{d.toLocaleDateString(locale, { weekday: "short", day: "numeric" })}</>;
}

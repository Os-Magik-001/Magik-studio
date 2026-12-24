"use client";

import { useNow } from "@/components/use-now";
import { useLang, useT } from "@/components/i18n";
import { formatDate } from "@/lib/dates";

// How long ago, the way a phone says it: "now", "12 min", "3 h", "yesterday", "5 days", then the
// date. Ticks by itself.
export function Ago({ value }: { value: string }) {
  const t = useT();
  const lang = useLang();
  const now = useNow(30_000);
  if (!now) return null;
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(value)) / 60_000));
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  // Whole nights between then and now, by the person's own clock.
  const nights = Math.max(0, Math.ceil((midnight.getTime() - Date.parse(value)) / 86_400_000));
  const text = minutes < 1 ? t("now", "à l'instant") : minutes < 60 ? `${minutes} min` : nights === 0 || minutes < 6 * 60 ? `${Math.floor(minutes / 60)} h` : nights === 1 ? t("yesterday", "hier") : nights < 7 ? t(`${nights} days`, `${nights} jours`) : formatDate(value, "dayMonth", true, lang);
  return <time dateTime={value}>{text}</time>;
}

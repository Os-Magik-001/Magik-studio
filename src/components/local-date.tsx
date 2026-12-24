"use client";

import { useSyncExternalStore } from "react";
import { formatDate, type DatePreset } from "@/lib/dates";
import { useLang } from "@/components/i18n";

const noop = () => () => {};

// False during SSR and hydration, true afterwards: lets dates switch to the
// viewer's locale and timezone without a hydration mismatch.
export function useHydrated() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

export function LocalDate({
  value,
  preset = "datetime",
  prefix,
}: {
  value: string;
  preset?: DatePreset;
  prefix?: string;
}) {
  const local = useHydrated();
  const lang = useLang();
  // Safari words French dates its own way ("à 18:30" for "18 h 30"): not a page gone wrong, and
  // the viewer's own wording takes over right after.
  return (
    <time dateTime={value} suppressHydrationWarning>
      {prefix}
      {formatDate(value, preset, local, lang)}
    </time>
  );
}

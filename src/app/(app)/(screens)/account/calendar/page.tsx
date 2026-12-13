import type { Metadata } from "next";
import { getViewer } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { WindowPage } from "@/components/desktop/window-page";
import { SettingsShell } from "@/components/settings/settings-shell";
import { CalendarSettings } from "./calendar-settings";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Calendar settings", "Réglages du calendrier") };
}

export default async function CalendarSettingsPage() {
  const viewer = await getViewer();
  const t = await getT();
  return (
    <WindowPage>
      <SettingsShell role={viewer.role} platform={viewer.platformAdmin} active="calendar" title={t("Calendar", "Calendrier")} description={t("How it looks, and how to see it in Google Calendar or on your iPhone.", "Son affichage, et comment le voir dans Google Agenda ou sur votre iPhone.")}>
        <CalendarSettings weekStart={viewer.preferences.weekStart ?? 1} view={viewer.preferences.calendarView ?? "month"} />
      </SettingsShell>
    </WindowPage>
  );
}

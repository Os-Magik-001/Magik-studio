import type { Metadata } from "next";
import { getViewer } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { WindowPage } from "@/components/desktop/window-page";
import { SettingsShell } from "@/components/settings/settings-shell";
import { googleLink } from "@/lib/google-calendar";
import { CalendarSettings } from "./calendar-settings";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Calendar settings", "Réglages du calendrier") };
}

export default async function CalendarSettingsPage({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  const viewer = await getViewer();
  const t = await getT();
  const [{ google: result }, link] = await Promise.all([searchParams, googleLink(viewer)]);
  return (
    <WindowPage>
      <SettingsShell role={viewer.role} platform={viewer.platformAdmin} active="calendar" title={t("Calendar", "Calendrier")} description={t("Google Calendar, iPhone, and how it looks.", "Google Agenda, iPhone et affichage.")}>
        <CalendarSettings
          weekStart={viewer.preferences.weekStart ?? 1}
          view={viewer.preferences.calendarView ?? "month"}
          google={link}
          googleResult={result && /^[a-z-]{2,20}$/.test(result) ? result : null}
          role={viewer.role}
        />
      </SettingsShell>
    </WindowPage>
  );
}

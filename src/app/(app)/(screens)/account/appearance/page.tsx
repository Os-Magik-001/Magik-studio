import type { Metadata } from "next";
import { getViewer } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { WindowPage } from "@/components/desktop/window-page";
import { SettingsShell } from "@/components/settings/settings-shell";
import { lookOf } from "@/lib/preferences";
import { AppearanceSettings } from "./appearance";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Appearance", "Apparence") };
}

export default async function AppearancePage() {
  const viewer = await getViewer();
  const t = await getT();
  return (
    <WindowPage>
      <SettingsShell role={viewer.role} platform={viewer.platformAdmin} active="appearance" title={t("Appearance", "Apparence")} description={t("Wallpaper, Dock and windows. They follow you to any computer.", "Fond d'écran, Dock et fenêtres. Ils vous suivent sur tout ordinateur.")}>
        <AppearanceSettings initial={lookOf(viewer.preferences)} />
      </SettingsShell>
    </WindowPage>
  );
}

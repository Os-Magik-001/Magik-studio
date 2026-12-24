import type { Metadata } from "next";
import { getViewer, type Role } from "@/lib/auth";
import { Button } from "@/components/ui";
import { WindowPage } from "@/components/desktop/window-page";
import { SettingsGroup, SettingsRow, SettingsShell } from "@/components/settings/settings-shell";
import { markNotificationsRead } from "@/app/actions/workflow";
import { NotificationSettings } from "./notification-settings";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Notifications", "Notifications") };
}

// The kinds of news each role can get.
const CATEGORIES: Record<Role, string[]> = {
  admin: ["videos", "comments", "scripts", "shoots", "production", "onboarding", "leads", "support", "calendar", "referrals", "studio"],
  editor: ["videos", "comments", "scripts", "shoots", "production", "calendar", "referrals", "studio"],
  videographer: ["videos", "shoots", "calendar", "referrals", "studio"],
  seller: ["onboarding", "leads", "support", "calendar", "referrals", "studio"],
  support: ["support", "onboarding", "calendar", "referrals", "studio"],
  client: ["videos", "comments", "scripts", "shoots", "support", "calendar", "referrals", "studio"],
};

export default async function NotificationSettingsPage() {
  const viewer = await getViewer();
  const t = await getT();
  const product = (await getBrand()).product;
  return (
    <WindowPage>
      <SettingsShell role={viewer.role} platform={viewer.platformAdmin} active="notifications" title={t("Notifications", "Notifications")} description={t(`Choose what ${product} tells you about.`, `Choisissez ce dont ${product} vous avise.`)}>
        <NotificationSettings initial={viewer.preferences.muted ?? []} categories={CATEGORIES[viewer.role]} />
        <SettingsGroup>
          <SettingsRow label={t("Mark everything as read", "Tout marquer comme lu")} hint={t("Clears the badge on the bell.", "Efface la pastille sur la cloche.")}>
            <form action={markNotificationsRead}>
              <Button variant="secondary" size="sm">
                {t("Mark all as read", "Tout marquer comme lu")}
              </Button>
            </form>
          </SettingsRow>
        </SettingsGroup>
      </SettingsShell>
    </WindowPage>
  );
}

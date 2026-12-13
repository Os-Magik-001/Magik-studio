import type { Metadata } from "next";
import { getViewer } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { Button } from "@/components/ui";
import { WindowPage } from "@/components/desktop/window-page";
import { SettingsGroup, SettingsRow, SettingsShell } from "@/components/settings/settings-shell";
import { signOutEverywhere } from "@/app/actions/account";
import { ChangePasswordForm } from "../forms";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Password & security", "Mot de passe et sécurité") };
}

export default async function SecurityPage() {
  const viewer = await getViewer();
  const t = await getT();
  return (
    <WindowPage>
      <SettingsShell role={viewer.role} platform={viewer.platformAdmin} active="security" title={t("Password & security", "Mot de passe et sécurité")} description={t("Change your password, or sign out everywhere.", "Changez votre mot de passe, ou déconnectez-vous partout.")}>
        <SettingsGroup title={t("Password", "Mot de passe")} description={t("Your studio manager can also set a new one for you.", "Le gestionnaire du studio peut aussi vous en donner un nouveau.")}>
          <div className="p-4">
            <ChangePasswordForm />
          </div>
        </SettingsGroup>
        <SettingsGroup title={t("Sessions", "Sessions")}>
          <SettingsRow label={t("Sign out everywhere", "Se déconnecter partout")} hint={t("On every computer and phone, this one included.", "Sur tous les ordinateurs et téléphones, celui-ci compris.")}>
            <form action={signOutEverywhere}>
              <Button variant="secondary" size="sm">
                {t("Sign out everywhere", "Se déconnecter partout")}
              </Button>
            </form>
          </SettingsRow>
        </SettingsGroup>
      </SettingsShell>
    </WindowPage>
  );
}

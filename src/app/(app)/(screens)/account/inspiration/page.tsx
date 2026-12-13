import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { loadInspiration } from "@/lib/inspiration/data";
import { WindowPage } from "@/components/desktop/window-page";
import { SettingsShell } from "@/components/settings/settings-shell";
import { EmptyState } from "@/components/ui";
import { InspirationBoard } from "@/components/inspiration/board";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Inspiration", "Inspiration") };
}

// Settings > Inspiration: the creators a client likes and the videos they love. The studio sees
// them and writes with them in mind.
export default async function InspirationSettingsPage() {
  const viewer = await requireRole("client");
  const t = await getT();
  const items = viewer.clientId ? await loadInspiration(viewer.clientId) : [];
  return (
    <WindowPage>
      <SettingsShell
        role={viewer.role}
        platform={viewer.platformAdmin}
        active="inspiration"
        title={t("Inspiration", "Inspiration")}
        description={t("Creators and videos you love. Your studio uses them.", "Les créateurs et vidéos que vous aimez. Votre studio s'en inspire.")}
      >
        {viewer.clientId ? <InspirationBoard clientId={viewer.clientId} items={items} /> : <EmptyState title={t("Not linked to a company yet", "Pas encore lié à une entreprise")} />}
      </SettingsShell>
    </WindowPage>
  );
}

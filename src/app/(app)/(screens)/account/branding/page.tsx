import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { createPlatformClient } from "@/lib/supabase/admin";
import { WindowPage } from "@/components/desktop/window-page";
import { SettingsShell } from "@/components/settings/settings-shell";
import { BrandingForm } from "./branding-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Branding", "Image de marque") };
}

// Settings > Branding, for the studio manager: the names, logos, accent colour and wallpaper
// that everyone in the studio and its clients see.
export default async function BrandingPage() {
  const viewer = await requireRole("admin");
  const brand = await getBrand();
  const t = await getT();
  const { data: agency } = await createPlatformClient().from("agencies").select("brand").eq("id", viewer.agencyId).maybeSingle();
  const stored = (agency?.brand ?? {}) as { logos?: Record<string, unknown>; icon?: unknown };
  // Which files are the studio's own (they can be taken away), not the ones it started with.
  const own = {
    mark: typeof stored.logos?.mark === "string",
    horizontal: typeof stored.logos?.horizontal === "string",
    horizontalDark: typeof stored.logos?.horizontalDark === "string",
    icon: typeof stored.icon === "string",
  };
  return (
    <WindowPage>
      <SettingsShell role={viewer.role} platform={viewer.platformAdmin} active="branding" title={t("Branding", "Image de marque")} description={t(`How ${brand.studio} looks to its team and its clients.`, `L'apparence de ${brand.studio} pour son équipe et ses clients.`)}>
        <BrandingForm brand={brand} own={own} customized={Object.keys(stored).length > 0} />
      </SettingsShell>
    </WindowPage>
  );
}

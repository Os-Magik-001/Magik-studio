import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { displayName, getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABEL } from "@/lib/workflow";
import { PageFace } from "@/components/analytics/page-face";
import { clientFaces } from "@/lib/client-pictures";
import { LocalDate } from "@/components/local-date";
import { WindowPage } from "@/components/desktop/window-page";
import { LanguageSwitch } from "@/components/i18n";
import { SettingsGroup, SettingsRow, SettingsShell } from "@/components/settings/settings-shell";
import { NameForm } from "./forms";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Settings", "Réglages") };
}

export default async function AccountPage() {
  const t = await getT();
  const viewer = await getViewer();
  const supabase = await createClient();
  const [{ data: profile }, { data: client }] = await Promise.all([
    supabase.from("profiles").select("created_at").eq("id", viewer.id).maybeSingle(),
    viewer.clientId ? supabase.from("clients").select("name").eq("id", viewer.clientId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const name = displayName(viewer);
  const product = (await getBrand()).product;
  const face = viewer.clientId ? ((await clientFaces()).get(viewer.clientId) ?? null) : null;
  return (
    <WindowPage>
      <SettingsShell role={viewer.role} platform={viewer.platformAdmin} active="general" title={t("General", "Général")} description={t(`Your name and your account in ${product}.`, `Votre nom et votre compte dans ${product}.`)}>
        <div className="frost flex items-center gap-4 rounded-[18px] p-5">
          <PageFace src={face} name={name} size={64} />
          <div className="min-w-0">
            <p className="truncate text-[19px] font-semibold text-ink">{name}</p>
            <p className="truncate text-[13.5px] text-muted">{viewer.email}</p>
            <p className="mt-1 text-[12.5px] text-ink-2">
              {t(ROLE_LABEL[viewer.role])}
              {client && ` · ${client.name}`}
            </p>
          </div>
        </div>
        <SettingsGroup title={t("Name", "Nom")} description={t("How you appear on comments, tasks and the calendar.", "Votre nom dans les commentaires, les tâches et le calendrier.")}>
          <div className="p-4">
            <NameForm fullName={viewer.fullName ?? ""} />
          </div>
        </SettingsGroup>
        <SettingsGroup title={t("Account", "Compte")}>
          <SettingsRow label={t("Email", "Courriel")} hint={t("You sign in with it. Your studio manager can change it.", "Vous vous connectez avec. Le gestionnaire du studio peut le changer.")}>
            <span className="text-[13.5px] text-ink-2">{viewer.email}</span>
          </SettingsRow>
          <SettingsRow label={t("Role", "Rôle")}>
            <span className="text-[13.5px] text-ink-2">{t(ROLE_LABEL[viewer.role])}</span>
          </SettingsRow>
          {profile && (
            <SettingsRow label={t("Member since", "Membre depuis")}>
              <span className="text-[13.5px] text-ink-2">
                <LocalDate value={profile.created_at} preset="date" />
              </span>
            </SettingsRow>
          )}
          {/* In both languages, so anyone finds it. */}
          <SettingsRow label="Language / Langue" hint={t("English or French, for the whole app.", "Anglais ou français, pour toute l'app.")}>
            <LanguageSwitch />
          </SettingsRow>
        </SettingsGroup>
        <SettingsGroup title={t("More", "Plus")}>
          {[
            { href: "/account/appearance", label: t("Wallpaper, Dock and windows", "Fond d'écran, Dock et fenêtres") },
            { href: "/account/notifications", label: t("What you're notified about", "Ce dont vous êtes avisé") },
            { href: "/account/calendar", label: t("Sync your calendar with Google or Apple", "Synchroniser votre calendrier avec Google ou Apple") },
            ...(viewer.role === "client" ? [{ href: "/account/inspiration", label: t("Creators and videos you love", "Les créateurs et vidéos que vous aimez") }] : []),
            { href: "/referrals", label: t("Your referral link and credits", "Votre lien de parrainage et vos crédits") },
          ].map((link) => (
            <Link key={link.href} href={link.href} className="flex items-center justify-between px-4 py-3 text-[13.5px] text-ink hover:bg-white/[0.04]">
              {link.label}
              <ChevronRight size={16} className="text-muted" aria-hidden />
            </Link>
          ))}
        </SettingsGroup>
      </SettingsShell>
    </WindowPage>
  );
}

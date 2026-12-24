import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { agencyDb } from "@/lib/supabase/agency";
import { WindowPage } from "@/components/desktop/window-page";
import { SettingsGroup, SettingsRow, SettingsShell } from "@/components/settings/settings-shell";
import { monthStart, summarize, tokensText } from "@/lib/usage";
import { ReferralRewardForm } from "./reward-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Studio settings", "Réglages du studio") };
}

// Settings > Studio, for the studio manager: what a referral is worth, and where the studio's
// other settings live.
export default async function StudioSettingsPage() {
  const viewer = await requireRole("admin");
  const t = await getT();
  const db = await agencyDb();
  const [{ data: studio }, { data: usage }] = await Promise.all([
    db.from("studio_settings").select("business_name, referral_reward").maybeSingle(),
    db.from("usage_events").select("kind, quantity").gte("created_at", monthStart()).limit(100000),
  ]);
  const used = summarize(usage ?? []);
  return (
    <WindowPage>
      <SettingsShell role={viewer.role} platform={viewer.platformAdmin} active="studio" title={t("Studio", "Studio")} description={t(`Settings for ${studio?.business_name ?? "the studio"}, shared by everyone.`, `Réglages de ${studio?.business_name ?? "votre studio"}, communs à tous.`)}>
        <SettingsGroup title={t("Referrals", "Parrainage")} description={t("Credits go to the referrer once you mark the referral as signed.", "Les crédits vont au parrain dès que vous marquez le parrainage comme signé.")}>
          <div className="p-4">
            <ReferralRewardForm reward={studio?.referral_reward ?? 100} />
          </div>
        </SettingsGroup>
        <SettingsGroup title={t("This month", "Ce mois-ci")} description={t("What the studio has used since the first of the month.", "Ce que le studio a utilisé depuis le premier du mois.")}>
          <SettingsRow label={t("Edits made", "Montages faits")}>
            <span className="text-[13.5px] font-semibold text-ink tabular-nums">{used.edits}</span>
          </SettingsRow>
          <SettingsRow label={t("AI tokens", "Jetons IA")}>
            <span className="text-[13.5px] font-semibold text-ink tabular-nums">{tokensText(used.tokens)}</span>
          </SettingsRow>
          <SettingsRow label={t("Research runs", "Recherches de tendances")}>
            <span className="text-[13.5px] font-semibold text-ink tabular-nums">{used.scrapes}</span>
          </SettingsRow>
        </SettingsGroup>
        <SettingsGroup title={t("Elsewhere", "Ailleurs")}>
          {[
            { href: "/onboarding/invoices", label: t("Invoice details: address, taxes, payment instructions", "Détails des factures : adresse, taxes, instructions de paiement") },
            { href: "/onboarding/payments", label: t("Payments: your clients' cards, with Stripe", "Paiements : les cartes de vos clients, avec Stripe") },
            { href: "/onboarding/packs", label: t("Packs: the offers you sell", "Forfaits : les offres que vous vendez") },
            { href: "/team", label: t("Team: people, roles, paused accounts", "Équipe : personnes, rôles, comptes suspendus") },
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

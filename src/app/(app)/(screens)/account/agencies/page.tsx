import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { l, plural } from "@/lib/i18n";
import { brandFrom } from "@/lib/brand";
import { createPlatformClient } from "@/lib/supabase/admin";
import { WindowPage } from "@/components/desktop/window-page";
import { LocalDate } from "@/components/local-date";
import { SettingsGroup, SettingsShell } from "@/components/settings/settings-shell";
import { summarize, monthStart, tokensText } from "@/lib/usage";
import { DomainsForm, EngineForm, NewAgencyForm, StarterLibraryForm } from "./agency-forms";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Agencies", "Agences") };
}

// Settings > Agencies, for the platform's owner only: every studio that uses the app, the
// address its people sign in at, and a new one. Nothing of an agency's own work shows here,
// only how many people and clients it has.
export default async function AgenciesPage() {
  const viewer = await getViewer();
  if (!viewer.platformAdmin) notFound();
  const t = await getT();
  const db = createPlatformClient();
  const [{ data: agencies }, { data: people }, { data: clients }, { data: usage }] = await Promise.all([
    db.from("agencies").select("id, slug, name, domains, brand, created_at, max_running_edits, sound_sets").order("created_at"),
    db.from("profiles").select("agency_id, role"),
    db.from("clients").select("agency_id"),
    db.from("usage_events").select("agency_id, kind, quantity").gte("created_at", monthStart()).limit(100000),
  ]);
  const count = (rows: { agency_id: string }[] | null, id: string) => (rows ?? []).filter((r) => r.agency_id === id).length;
  return (
    <WindowPage>
      <SettingsShell role={viewer.role} platform active="agencies" title={t("Agencies", "Agences")} description={t("The studios that use the app. Each sees only its own people and clients.", "Les studios qui utilisent l'app. Chacun ne voit que ses propres personnes et clients.")}>
        {(agencies ?? []).map((a) => {
          const brand = brandFrom(a);
          const team = (people ?? []).filter((p) => p.agency_id === a.id && p.role !== "client").length;
          const used = summarize((usage ?? []).filter((u) => u.agency_id === a.id));
          const clientCount = count(clients, a.id);
          return (
            <SettingsGroup key={a.id}>
              <div className="flex flex-wrap items-center gap-3 px-4 py-3.5">
                <span aria-hidden className="h-9 w-9 shrink-0 rounded-[10px]" style={{ background: brand.accent }} />
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-semibold text-ink">{a.name}</p>
                  <p className="text-[12.5px] text-muted">
                    {brand.product} · {t(`${team} on the team`, `${team} dans l'équipe`)} · {clientCount} {plural(t.lang, clientCount, l("client", "client"), l("clients", "clients"))} · {t("since", "depuis le")} <LocalDate value={a.created_at} preset="short" />
                  </p>
                </div>
                <code className="rounded-md bg-white/[0.07] px-2 py-0.5 text-[12px] text-ink-2">{a.slug}</code>
              </div>
              <div className="px-4 py-3 text-[13px] text-ink-2">
                {t("This month: ", "Ce mois-ci : ")}
                <span className="font-semibold text-ink">{used.edits}</span> {plural(t.lang, used.edits, l("edit made", "montage fait"), l("edits made", "montages faits"))}, <span className="font-semibold text-ink">{tokensText(used.tokens)}</span> {t("AI tokens", "jetons IA")},{" "}
                <span className="font-semibold text-ink">{used.scrapes}</span> {plural(t.lang, used.scrapes, l("research run", "recherche"), l("research runs", "recherches"))}.
              </div>
              <div className="px-4 py-3.5">
                <DomainsForm agencyId={a.id} domains={a.domains} first={a.slug === "magik"} />
              </div>
              <div className="px-4 py-3.5">
                <EngineForm agencyId={a.id} maxRunningEdits={a.max_running_edits} soundSets={a.sound_sets} />
              </div>
              <div className="px-4 py-3.5">
                <StarterLibraryForm agencyId={a.id} />
              </div>
            </SettingsGroup>
          );
        })}
        <SettingsGroup
          title={t("New agency", "Nouvelle agence")}
          description={t(
            "Its first studio manager signs in at the address you give, then sets up the rest. Point the address to the app at your host first.",
            "Son premier gestionnaire du studio se connecte à l'adresse indiquée, puis configure le reste. Pointez d'abord l'adresse vers l'app chez votre hébergeur.",
          )}
        >
          <div className="p-4">
            <NewAgencyForm />
          </div>
        </SettingsGroup>
      </SettingsShell>
    </WindowPage>
  );
}

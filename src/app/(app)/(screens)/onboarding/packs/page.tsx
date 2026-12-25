import type { Metadata } from "next";
import { WELCOME, requireRole } from "@/lib/auth";
import { agencyDb } from "@/lib/supabase/agency";
import { formatMoney } from "@/lib/onboarding";
import { l, plural } from "@/lib/i18n";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { setPackActive } from "@/app/actions/onboarding";
import { PackForm } from "../forms";
import { OnboardingTabs } from "../progress";
import { WindowPage } from "@/components/desktop/window-page";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Packs", "Forfaits") };
}

// The offers sellers choose from. The studio manager sets them; sellers see them.
export default async function PacksPage() {
  const t = await getT();
  const viewer = await requireRole(...WELCOME);
  const admin = await agencyDb();
  const [{ data: packs }, { data: settings }, { data: clients }] = await Promise.all([
    admin.from("packs").select("*").order("active", { ascending: false }).order("sort").order("price_cents"),
    admin.from("studio_settings").select("currency").maybeSingle(),
    admin.from("clients").select("pack_id").not("pack_id", "is", null),
  ]);
  const currency = settings?.currency ?? "CAD";
  const used = (id: string) => clients?.filter((c) => c.pack_id === id).length ?? 0;
  const editable = viewer.role === "admin";

  return (
    <WindowPage>
      <PageHeader
        eyebrow={viewer.role === "support" ? undefined : t("Sales", "Ventes")}
        title={t("Onboarding", "Accueil client")}
        description={t("The packs you sell: each sets the invoice price and the revision rounds.", "Les forfaits que vous vendez : chacun fixe le prix facturé et les rondes de modifications.")}
      />
      <OnboardingTabs active="packs" manager={viewer.role === "admin"} />
      <div className="grid gap-6 @min-[80rem]:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex flex-col gap-3">
          {!packs?.length ? (
            <EmptyState title={t("No packs yet", "Aucun forfait pour l'instant")}>
              {editable ? t("Add the first one: name, price and what's included.", "Ajoutez le premier : nom, prix et contenu.") : t("The studio manager adds them.", "Le gestionnaire du studio les ajoute.")}
            </EmptyState>
          ) : (
            packs.map((p) => (
              <Card key={p.id} className={p.active ? "" : "opacity-60"}>
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="text-[15px] font-semibold text-ink">{p.name}</h3>
                        {!p.active && <Badge>{t("Archived", "Archivé")}</Badge>}
                      </div>
                      <p className="mt-0.5 truncate text-[12.5px] text-muted">
                        {[
                          p.videos_per_month && `${p.videos_per_month} ${plural(t.lang, p.videos_per_month, l("video", "vidéo"), l("videos", "vidéos"))} ${t("a month", "par mois")}`,
                          `${p.revision_rounds} ${plural(t.lang, p.revision_rounds, l("revision round", "ronde de modifications"), l("revision rounds", "rondes de modifications"))}`,
                          // Typed features often say the two numbers again.
                          ...p.features.filter((f) => !new RegExp(`^${p.videos_per_month ?? "-"}\\s+(?:short\\s+|courtes\\s+)?vid[ée]os?\\b`, "i").test(f.trim()) && !new RegExp(`^${p.revision_rounds}\\s+(?:revision|ronde|révision)`, "i").test(f.trim())),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-display text-[20px] font-bold text-ink tabular-nums">{formatMoney(p.price_cents, currency, t.lang)}</p>
                      <p className="text-[12px] text-muted">
                        {p.billing === "monthly" ? t("per month", "par mois") : t("one time", "paiement unique")} · {used(p.id)} {plural(t.lang, used(p.id), l("client", "client"), l("clients", "clients"))}
                      </p>
                    </div>
                  </summary>
                  {editable && (
                    <div className="border-t border-white/[0.07] px-5 py-5">
                      <PackForm pack={p} />
                      <form action={setPackActive} className="mt-3 border-t border-white/[0.07] pt-3">
                        <input type="hidden" name="packId" value={p.id} />
                        <input type="hidden" name="active" value={p.active ? "0" : "1"} />
                        <Button variant="ghost" size="sm">
                          {p.active ? t("Archive (sellers won't see it)", "Archiver (masqué aux vendeurs)") : t("Bring back", "Réactiver")}
                        </Button>
                      </form>
                    </div>
                  )}
                </details>
              </Card>
            ))
          )}
        </div>
        {editable && (
          <Card className="h-fit">
            <CardHeader title={t("New pack", "Nouveau forfait")} description={t("Prices before taxes; taxes are added on the invoice.", "Prix avant taxes ; les taxes s'ajoutent sur la facture.")} />
            <div className="p-5">
              <PackForm />
            </div>
          </Card>
        )}
      </div>
    </WindowPage>
  );
}

import Link from "next/link";
import type { Metadata } from "next";
import { ChevronRight, Plus } from "lucide-react";
import { WELCOME, requireRole } from "@/lib/auth";
import { onboardingFacts } from "@/lib/home";
import { stepByKey } from "@/lib/onboarding";
import { agencyDb } from "@/lib/supabase/agency";
import { Badge, Card, CardHeader, EmptyState, LinkButton, PageHeader, Select, cx } from "@/components/ui";
import { clientFaces } from "@/lib/client-pictures";
import { PageFace } from "@/components/analytics/page-face";
import { LocalDate } from "@/components/local-date";
import { SegmentedNav } from "@/components/segmented";
import { startOnboarding } from "@/app/actions/onboarding";
import { LaneProgress, OnboardingTabs } from "./progress";
import { WindowPage } from "@/components/desktop/window-page";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Onboarding", "Accueil client") };
}

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const t = await getT();
  const viewer = await requireRole(...WELCOME);
  const { show } = await searchParams;
  const admin = await agencyDb();
  const [all, { data: packs }, { data: sellers }, { data: clients }, faces] = await Promise.all([
    onboardingFacts(admin),
    admin.from("packs").select("id, name"),
    admin.from("profiles").select("id, full_name, email").in("role", ["admin", "seller"]),
    admin.from("clients").select("id, name, onboardings(client_id)").order("name"),
    clientFaces(),
  ]);
  const finished = all.filter((o) => o.step === "done");
  const open = all.filter((o) => o.step !== "done");
  const list = (show === "done" ? finished : open).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const packName = (id: string | null) => packs?.find((p) => p.id === id)?.name;
  const sellerName = (id: string | null) => {
    const s = sellers?.find((p) => p.id === id);
    return s ? (s.full_name ?? s.email.split("@")[0]) : null;
  };
  // Clients from before onboarding, who can be taken through it too.
  const legacy = (clients ?? []).filter((c) => !c.onboardings);

  return (
    <WindowPage>
      <PageHeader
        eyebrow={viewer.role === "support" ? undefined : t("Sales", "Ventes")}
        title={t("Onboarding", "Accueil client")}
        description={t("Set the client up, then send one link: they finish with their brand.", "Préparez le client, puis envoyez un lien : il termine avec sa marque.")}
        actions={
          <LinkButton href="/onboarding/new" variant="primary">
            <Plus size={16} aria-hidden /> {t("New client", "Nouveau client")}
          </LinkButton>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <OnboardingTabs active="clients" manager={viewer.role === "admin"} />
        <div className="mb-6">
          <SegmentedNav
            active={show === "done" ? "done" : "open"}
            items={[
              { key: "open", label: t("In progress", "En cours"), href: "/onboarding", count: open.length },
              { key: "done", label: t("Finished", "Terminés"), href: "/onboarding?show=done", count: finished.length },
            ]}
          />
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState title={show === "done" ? t("No finished onboarding yet", "Aucun accueil terminé pour l'instant") : t("Nobody to onboard right now", "Aucun client à accueillir pour l'instant")}>
          {show === "done" ? t("Clients appear here once they've set up their brand.", "Les clients apparaissent ici une fois leur marque configurée.") : t("Start with New client: it takes two minutes.", "Commencez par Nouveau client : c'est l'affaire de deux minutes.")}
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {list.map((o) => {
            const step = o.step === "done" ? null : stepByKey(o.step);
            return (
              <li key={o.client.id}>
                <Link
                  href={`/onboarding/${o.client.id}`}
                  className="frost group flex items-center gap-4 rounded-[18px] px-5 py-4 transition-colors hover:bg-white/[0.07]"
                >
                  <PageFace src={faces.get(o.client.id) ?? null} name={o.client.name} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[15px] font-semibold text-ink">{o.client.name}</span>
                      {packName(o.client.pack_id) && <Badge>{packName(o.client.pack_id)}</Badge>}
                    </div>
                    <p className="mt-0.5 truncate text-[12.5px] text-muted">
                      {o.client.contact_name ?? t("No contact yet", "Aucun contact pour l'instant")}
                      {o.client.email && ` · ${o.client.email}`}
                      {sellerName(o.client.seller_id) && t(` · sold by ${sellerName(o.client.seller_id)}`, ` · vendu par ${sellerName(o.client.seller_id)}`)}
                    </p>
                  </div>
                  <div className="hidden flex-col items-end gap-1.5 @min-[40rem]:flex">
                    <LaneProgress facts={o.facts} current={o.step} />
                    <span className={cx("text-[12px]", step?.lane === "seller" ? "text-accent" : "text-muted")}>
                      {step ? (step.lane === "seller" ? t(`Your turn: ${step.label.en}`, `À vous : ${step.label.fr}`) : t(`The client: ${step.label.en}`, `Le client : ${step.label.fr}`)) : <LocalDate value={o.createdAt} preset="date" prefix={t("Started ", "Commencé le ")} />}
                    </span>
                  </div>
                  <ChevronRight size={18} className="text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {legacy.length > 0 && (
        <Card className="mt-8">
          <CardHeader title={t("An existing client", "Un client existant")} description={t("Take an earlier client through onboarding.", "Faites passer un client existant par l'accueil.")} />
          <form action={startOnboarding} className="flex flex-wrap items-center gap-3 px-5 py-4">
            <Select name="clientId" required defaultValue="" className="max-w-xs">
              <option value="" disabled>
                {t("Choose a client…", "Choisir un client…")}
              </option>
              {legacy.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <button className="h-9 rounded-full bg-white/[0.08] px-4 text-[13.5px] font-medium text-ink hover:bg-white/[0.13]">{t("Start onboarding", "Commencer l'accueil")}</button>
          </form>
        </Card>
      )}
    </WindowPage>
  );
}

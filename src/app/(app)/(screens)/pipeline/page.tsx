import Link from "next/link";
import type { Metadata } from "next";
import { LayoutGrid, List } from "lucide-react";
import { getViewer, requireRole } from "@/lib/auth";
import { videoStatusLabel } from "@/lib/workflow";
import { PHASES } from "@/lib/pipeline";
import { byUrgency, daysFrom, pipelineCards, pipelineToday } from "@/lib/pipeline-cards";
import { Avatar, EmptyState, LinkButton, PageHeader, cx } from "@/components/ui";
import { PageFace } from "@/components/analytics/page-face";
import { clientFaces } from "@/lib/client-pictures";
import { WhoDot } from "@/components/pipeline";
import { BoardCard, Chip, Due, Stat, type BoardCardData } from "@/components/pipeline-board";
import { AutoRefresh } from "@/components/auto-refresh";
import { WindowPage } from "@/components/desktop/window-page";
import { ClientPipeline } from "./client-pipeline";
import { getT } from "@/lib/i18n-server";
import { getBrand } from "@/lib/brand-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Pipeline", "Production") };
}

type Filters = { client?: string; who?: string; view?: string; mine?: string; done?: string };

// Clients see their own videos' journey; the studio sees the board.
export default async function PipelinePage({ searchParams }: { searchParams: Promise<Filters> }) {
  const viewer = await getViewer();
  if (viewer.role === "client") return <ClientPipeline viewer={viewer} />;
  return <StudioPipeline searchParams={searchParams} />;
}

async function StudioPipeline({ searchParams }: { searchParams: Promise<Filters> }) {
  const [t, { crew }] = await Promise.all([getT(), getBrand()]);
  const viewer = await requireRole("admin", "editor");
  const filters = await searchParams;
  const [all, faces] = await Promise.all([pipelineCards(crew), clientFaces()]);
  const faceOf = (c: { id: string; name: string } | null, size: number) => (c ? <PageFace src={faces.get(c.id) ?? null} name={c.name} size={size} /> : null);
  const day = pipelineToday();

  // Filters live in the address, so a view can be shared and the back button works.
  const clients = [...new Map(all.flatMap((c) => (c.client ? [[c.client.id, c.client] as const] : []))).values()].sort((a, b) => a.name.localeCompare(b.name));
  const scoped = all.filter((c) => (!filters.client || c.client?.id === filters.client) && (filters.mine !== "1" || c.editorId === viewer.id));
  const open = scoped.filter((c) => c.status !== "delivered");
  const counts = {
    studio: open.filter((c) => c.next.who === "studio").length,
    client: open.filter((c) => c.next.who === "client").length,
    engine: open.filter((c) => c.next.who === "engine").length,
    crew: open.filter((c) => c.next.who === "crew").length,
    overdue: open.filter((c) => c.overdue).length,
  };
  const shown = open.filter((c) => (filters.who === "overdue" ? c.overdue : !filters.who || c.next.who === filters.who));
  const recentCut = daysFrom(day, -30);
  const delivered = scoped.filter((c) => c.status === "delivered" && (filters.done === "all" || c.updated.slice(0, 10) >= recentCut));
  const sorted = (cards: BoardCardData[]) => [...cards].sort(byUrgency);
  const href = (change: Partial<Filters>) => {
    const next = { ...filters, ...change };
    const q = new URLSearchParams(Object.entries(next).filter((e): e is [string, string] => !!e[1]));
    return q.size ? `/pipeline?${q}` : "/pipeline";
  };
  const list = filters.view === "list";
  const working = open.some((c) => c.next.who === "engine");

  return (
    <WindowPage>
      <PageHeader
        eyebrow={viewer.role === "admin" ? t("Every client", "Tous les clients") : t("Your clients", "Vos clients")}
        title={t("Pipeline", "Production")}
        description={t("Where every video stands, what comes next and who it's waiting on.", "Où en est chaque vidéo, la suite et qui on attend.")}
        actions={
          viewer.role === "admin" ? (
            <LinkButton href="/clients" variant="primary">
              {t("New video", "Nouvelle vidéo")}
            </LinkButton>
          ) : null
        }
      />
      {working && <AutoRefresh seconds={15} />}
      {all.length === 0 ? (
        <EmptyState title={t("No videos yet", "Aucune vidéo pour l'instant")}>
          {viewer.role === "admin"
            ? t("Create a client, then add their first video.", "Créez un client, puis ajoutez sa première vidéo.")
            : t("When the studio manager assigns you a client, their videos show up here.", "Quand le gestionnaire du studio vous assigne un client, ses vidéos apparaissent ici.")}
        </EmptyState>
      ) : (
        <>
          {/* Who is it waiting on: each count filters the board. */}
          <div className="mb-4 grid grid-cols-2 gap-2 @min-[40rem]:grid-cols-3 @min-[64rem]:grid-cols-6">
            <Stat href={href({ who: undefined })} active={!filters.who} label={t("In progress", "En cours")} value={open.length} />
            <Stat href={href({ who: "studio" })} active={filters.who === "studio"} label={t("Needs the studio", "Attend le studio")} value={counts.studio} who="studio" />
            <Stat href={href({ who: "client" })} active={filters.who === "client"} label={t("With the client", "Chez le client")} value={counts.client} who="client" />
            <Stat href={href({ who: "crew" })} active={filters.who === "crew"} label={t("With the videographer", "Chez le vidéaste")} value={counts.crew} who="crew" />
            <Stat href={href({ who: "engine" })} active={filters.who === "engine"} label={t("The engine is working", "Le moteur travaille")} value={counts.engine} who="engine" />
            <Stat href={href({ who: "overdue" })} active={filters.who === "overdue"} label={t("Overdue", "En retard")} value={counts.overdue} danger={counts.overdue > 0} />
          </div>

          <div className="mb-5 flex flex-wrap items-center gap-2">
            <nav aria-label={t("Client", "Client")} className="flex min-w-0 grow basis-full flex-wrap gap-1.5 @min-[48rem]:basis-0">
              <Chip href={href({ client: undefined })} active={!filters.client}>
                {t("All clients", "Tous les clients")}
              </Chip>
              {clients.map((c) => (
                <Chip key={c.id} href={href({ client: c.id })} active={filters.client === c.id}>
                  <span className="flex items-center gap-1.5">
                    {faceOf(c, 20)}
                    {c.name}
                  </span>
                </Chip>
              ))}
            </nav>
            <Chip href={href({ mine: filters.mine === "1" ? undefined : "1" })} active={filters.mine === "1"}>
              {t("My videos", "Mes vidéos")}
            </Chip>
            <div className="glass flex rounded-full p-0.5" role="group" aria-label={t("View", "Affichage")}>
              <Link href={href({ view: undefined })} aria-current={!list ? "page" : undefined} className={cx("flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px]", !list ? "bg-white/12 text-ink" : "text-muted hover:text-ink")}>
                <LayoutGrid size={14} aria-hidden /> {t("Board", "Tableau")}
              </Link>
              <Link href={href({ view: "list" })} aria-current={list ? "page" : undefined} className={cx("flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px]", list ? "bg-white/12 text-ink" : "text-muted hover:text-ink")}>
                <List size={14} aria-hidden /> {t("List", "Liste")}
              </Link>
            </div>
          </div>

          {list ? (
            <div className="flex flex-col gap-6">
              {PHASES.filter((p) => p.key !== "done").map((phase) => {
                const items = sorted(shown.filter((c) => phase.statuses.includes(c.status)));
                if (!items.length) return null;
                return (
                  <section key={phase.key} aria-label={t(phase.label)} className="frost overflow-hidden rounded-[22px]">
                    <h2 className="flex items-baseline gap-2 border-b border-white/[0.07] px-5 py-3 text-sm font-semibold text-ink">
                      {t(phase.label)} <span className="font-normal text-muted">{items.length}</span>
                      <span className="ml-auto text-xs font-normal text-muted">{t(phase.hint)}</span>
                    </h2>
                    <ul className="divide-y divide-line">
                      {items.map((c) => (
                        <li key={c.id}>
                          <Link href={`/videos/${c.id}`} className="grid grid-cols-1 gap-x-4 gap-y-1 px-5 py-3 hover:bg-white/[0.03] @min-[48rem]:grid-cols-[minmax(0,1.4fr)_120px_minmax(0,1.6fr)_90px_28px] @min-[48rem]:items-center">
                            <span className="flex min-w-0 items-center gap-3">
                              {faceOf(c.client, 34)}
                              <span className="min-w-0">
                                <span className="block truncate text-xs text-muted">{c.client?.name}</span>
                                <span className="block truncate text-sm font-medium text-ink">{c.title}</span>
                              </span>
                            </span>
                            <span className="text-xs text-ink-2">{videoStatusLabel(c.status, t.lang)}</span>
                            <span className="flex min-w-0 items-center gap-2 text-[13px] text-ink-2">
                              <WhoDot who={c.next.who} />
                              <span className="truncate">{t(c.next.label)}</span>
                            </span>
                            <Due card={c} />
                            <span>{c.editor && <Avatar name={c.editor} size={24} />}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
              {shown.length === 0 && <EmptyState title={t("Nothing here", "Rien ici")}>{t("No video matches these filters.", "Aucune vidéo ne correspond à ces filtres.")}</EmptyState>}
            </div>
          ) : (
            <div className="pb-4">
              <div className="grid gap-3 @min-[40rem]:grid-cols-2 @min-[80rem]:grid-cols-4">
                {PHASES.filter((p) => p.key !== "done").map((phase) => {
                  const items = sorted(shown.filter((c) => phase.statuses.includes(c.status)));
                  return (
                    <section key={phase.key} aria-label={t(phase.label)} className="flex min-w-0 flex-col gap-2">
                      <div className="px-1">
                        <h2 className="flex items-center justify-between text-[13px] font-semibold text-ink">
                          {t(phase.label)}
                          <span className="rounded-full bg-white/8 px-2 py-0.5 text-[11px] font-medium text-ink-2 tabular-nums">{items.length}</span>
                        </h2>
                        <p className="text-[11px] text-muted">{t(phase.hint)}</p>
                      </div>
                      <div className="flex min-h-28 flex-col gap-2 rounded-[20px] bg-white/[0.03] p-2 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)]">
                        {items.map((c) => (
                          <BoardCard key={c.id} card={c} face={(c.client && faces.get(c.client.id)) ?? null} />
                        ))}
                        {items.length === 0 && <p className="px-2 py-6 text-center text-xs text-muted">{t("Nothing here", "Rien ici")}</p>}
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          )}

          <section aria-label={t("Delivered", "Livrées")} className="mt-8">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-ink">
                {t("Delivered", "Livrées")} <span className="font-normal text-muted">{filters.done === "all" ? t("· all", "· toutes") : t("· last 30 days", "· 30 derniers jours")}</span>
              </h2>
              <Link href={href({ done: filters.done === "all" ? undefined : "all" })} className="text-xs text-accent hover:underline">
                {filters.done === "all" ? t("Only the last 30 days", "Seulement les 30 derniers jours") : t("Show all", "Tout afficher")}
              </Link>
            </div>
            {delivered.length ? (
              <ul className="flex flex-wrap gap-2">
                {delivered.map((c) => (
                  <li key={c.id}>
                    <Link href={`/videos/${c.id}`} className="frost inline-flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] hover:border-line-strong">
                      {faceOf(c.client, 20) ?? <WhoDot who="done" />}
                      <span className="text-muted">{c.client?.name}</span>
                      <span className="text-ink">{c.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted">
                {filters.done === "all" ? t("Nothing delivered yet.", "Rien de livré pour l'instant.") : t("Nothing delivered in the last 30 days.", "Rien de livré dans les 30 derniers jours.")}
              </p>
            )}
          </section>
        </>
      )}
    </WindowPage>
  );
}

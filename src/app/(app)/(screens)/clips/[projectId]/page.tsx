import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronDown, LoaderCircle } from "lucide-react";
import { removeProject } from "@/app/actions/clips";
import { PageFace } from "@/components/analytics/page-face";
import { AutoRefresh } from "@/components/auto-refresh";
import { KeptBar, QuickJudge, RetryButton, SearchAgain } from "@/components/clips/kit";
import { Making } from "@/components/clips/steps";
import { DeleteButton } from "@/components/delete-button";
import { WindowPage } from "@/components/desktop/window-page";
import { Cover } from "@/components/trials/kit";
import { cx } from "@/components/ui";
import { clipsViewer, loadProject, type ClipCard } from "@/lib/clips/data";
import { problemOf } from "@/lib/clips/problems";
import { clockOf, lastsOf } from "@/lib/clips/words";
import { l, type T } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { FranchiseShell as BigShell } from "../../franchises/shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Clips", "Clips") };
}

const SHOWS = ["new", "kept", "skipped"] as const;
type Show = (typeof SHOWS)[number];

// One long video's clips: how far the engine is, then the wall to go through.
export default async function ProjectPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<{ show?: string }> }) {
  await clipsViewer();
  const [{ projectId }, q, t] = await Promise.all([params, searchParams, getT()]);
  const p = await loadProject(projectId);
  if (!p) notFound();

  const of = (s: Show) => p.cards.filter((c) => c.decision === s);
  const show: Show = SHOWS.find((s) => s === q.show) ?? (of("new").length || !of("kept").length ? "new" : "kept");
  const cards = of(show);
  const making = p.state === "waiting" || p.state === "working";
  const redone = p.cards.some((c) => c.state === "queued" || c.state === "making");
  const kept = p.cards.filter((c) => c.decision === "kept");
  const files = kept.filter((c) => c.file);
  const total = p.sources.reduce((n, s) => n + (s.seconds ?? 0), 0);
  const names: Record<Show, string> = { new: t("To see", "À voir"), kept: t("Kept", "Gardés"), skipped: t("Skipped", "Écartés") };

  return (
    <WindowPage>
      {(making || redone || files.length < kept.length) && <AutoRefresh seconds={6} />}
      <BigShell title={p.title} lead={<PageFace src={p.face} name={p.client ?? t("Studio", "Studio")} size={46} />} back={{ href: "/clips", label: l("Mass clipping", "Clips en masse") }}>
        <div className="crm-body gap-7">
          {p.state === "failed" && (
            <section className="lg rounded-[34px] p-6 @min-[46rem]:p-9">
              <h2 className="prod-title is-wide max-w-[24ch] text-ink">{t("It stopped here.", "Ça s'est arrêté ici.")}</h2>
              <p className="mt-3 max-w-[60ch] text-[18px] text-ink-2">{t(problemOf(p.error))}</p>
              <div className="mt-6">
                <RetryButton kind="project" id={p.id} />
              </div>
            </section>
          )}
          {making && <Making step={p.step} waiting={p.state === "waiting"} progress={p.progress} made={p.cards.filter((c) => c.state === "ready" || c.state === "failed").length} of={p.cards.length} />}

          {p.cards.length > 0 && (
            <>
              <nav aria-label={t("Clips", "Clips")} className="flex flex-wrap gap-2.5">
                {SHOWS.map((s) => (
                  <Link key={s} href={s === "new" ? `/clips/${p.id}?show=new` : `/clips/${p.id}?show=${s}`} aria-current={s === show ? "page" : undefined} className={cx("crm-chip", s === show && "is-on")}>
                    {names[s]} <span className="tabular-nums opacity-70">{of(s).length}</span>
                  </Link>
                ))}
              </nav>
              {cards.length ? (
                <ul className="trial-wall">
                  {cards.map((c) => (
                    <Card key={c.id} c={c} href={`/clips/${p.id}/${c.id}`} t={t} />
                  ))}
                </ul>
              ) : (
                <p className="py-14 text-center text-[19px] text-muted">{show === "new" ? t("You've seen them all.", "Vous les avez tous vus.") : show === "kept" ? t("Press the check on a clip to keep it.", "Appuyez sur le crochet d'un clip pour le garder.") : t("Nothing here.", "Rien ici.")}</p>
              )}
            </>
          )}
          {kept.length > 0 && <KeptBar projectId={p.id} kept={kept.length} ready={files.length} sent={files.filter((c) => c.sent).length} client={p.client} />}

          {!making && p.state === "done" && !p.cards.length && (
            <div className="py-12 text-center">
              <h2 className="prod-title is-wide mx-auto max-w-[24ch] text-ink">{t("No moment here stands on its own.", "Aucun moment ne se comprend tout seul.")}</h2>
              <p className="mx-auto mt-3 max-w-[44ch] text-[18px] text-muted">{t("Tell us what to look for, and we search again.", "Dites-nous quoi chercher, et on cherche encore.")}</p>
              <SearchAgain id={p.id} notes={p.settings.notes} />
            </div>
          )}

          <footer className="mt-auto flex flex-col gap-5 pt-4">
            {p.leftOut.length > 0 && (
              <details className="group">
                <summary className="crm-chip w-fit cursor-pointer list-none">
                  {t(`${p.leftOut.length} moments left out`, `${p.leftOut.length} moments laissés de côté`)} <ChevronDown size={17} aria-hidden className="transition-transform group-open:rotate-180" />
                </summary>
                <ul className="lg crm-group mt-4">
                  {p.leftOut.map((x, i) => (
                    <li key={i} className="px-5">
                      <div className="crm-line-in flex-col items-start! gap-0.5!">
                        <span className="text-[17px] font-medium text-ink">{x.about}</span>
                        {x.why && <span className="text-[16px] text-muted">{x.why}</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 text-[15.5px] text-muted">
              <span>{total > 0 && (p.sources.length > 1 ? t(`${p.sources.length} videos, ${lastsOf(total)}`, `${p.sources.length} vidéos, ${lastsOf(total)}`) : t(`From ${lastsOf(total)} of footage`, `Tirés de ${lastsOf(total)} d'images`))}</span>
              <DeleteButton action={removeProject} id={p.id} field="projectId" label={t("Delete", "Supprimer")} to="/clips" ask={p.cards.length ? t(`All the clips of “${p.title}” go too. Those already in production stay.`, `Tous les clips de « ${p.title} » partent aussi. Ceux déjà en production restent.`) : t(`Delete “${p.title}”?`, `Supprimer « ${p.title} » ?`)} />
            </div>
          </footer>
        </div>
      </BigShell>
    </WindowPage>
  );
}

function Card({ c, href, t }: { c: ClipCard; href: string; t: T }) {
  const name = c.title ?? c.why;
  const working = c.state === "queued" || c.state === "making";
  return (
    <li className="relative">
      <Link href={href} className={cx("trial-pick group", c.decision === "skipped" && "opacity-55")}>
        <span className="relative block">
          <Cover cover={c.poster} video={null} className="aspect-[9/16] w-full rounded-[24px]" />
          {working && (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-[24px] bg-black/45 text-white">
              <LoaderCircle size={28} className="animate-spin" aria-hidden />
              <span className="text-[15px] font-semibold">{c.state === "making" ? t("Being cut", "Au montage") : t("In line", "En attente")}</span>
            </span>
          )}
          {c.state === "failed" && <span className="absolute inset-x-3 top-3 rounded-full bg-danger px-3 py-1 text-center text-[14px] font-semibold text-white">{t("Couldn't be made", "Création impossible")}</span>}
          {c.seconds !== null && !working && <span className="absolute top-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-[14px] font-semibold text-white tabular-nums">{clockOf(c.seconds)}</span>}
          {c.version > 1 && <span className="absolute top-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-[14px] font-semibold text-white">{t(`Start ${c.version}`, `Début ${c.version}`)}</span>}
        </span>
        <span className="mt-3 line-clamp-2 px-1 text-[17px] leading-snug font-semibold text-ink">{name}</span>
      </Link>
      {c.state === "ready" && <QuickJudge id={c.id} decision={c.decision} name={name} />}
    </li>
  );
}

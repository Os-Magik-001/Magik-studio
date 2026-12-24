"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowRight, ChevronRight, Plus, TriangleAlert } from "lucide-react";
import { cx } from "@/components/ui";
import { BrandMark } from "@/components/brand";
import { useT } from "@/components/i18n";
import { Delta, PageGlyph, TinySpark } from "@/components/analytics/figures";
import { NoStats } from "@/components/analytics/no-stats";
import { PageFace } from "@/components/analytics/page-face";
import { chipLook } from "@/components/analytics/looks";
import { PostPicture, PostTile, postHref } from "@/components/analytics/posts";
import { Tiles, Trends } from "@/components/analytics/sheet";
import { Panel } from "@/components/home/panels";
import { numbers } from "@/lib/analytics/format";
import { hasNumbers } from "@/lib/analytics/headline";
import type { SocialHome, SocialScope } from "@/lib/home-social";

// The clients' Instagram and Facebook on the desktop: their faces in a row, the way Instagram
// shows stories; one opens its numbers, its curve and its best videos, "All" compares them. A
// client whose pages aren't connected says so: it never shows a number.

const ALL = "all";
// Past this many unconnected clients, "All" sends to Analytics for the rest.
const MISSING_SHOWN = 6;

export function SocialPanel({ data }: { data: SocialHome }) {
  const t = useT();
  const { scopes, missing } = data;
  const [picked, setPicked] = useState<string | null>(null);
  // Followed again each time: a client whose pages were just removed isn't left on screen.
  const chosen = scopes.find((s) => s.id === picked) ?? (picked === null && scopes.length === 1 ? scopes[0] : null);
  const without = chosen ? null : (missing.find((c) => c.id === picked) ?? null);
  const everyone = !chosen && !without;
  const title = data.meta ? "Instagram & Facebook" : t("Social media", "Réseaux sociaux");
  const href = chosen || without ? `/analytics?for=${(chosen ?? without)!.id}` : "/analytics";
  return (
    <Panel
      id="social"
      href={href}
      title={title}
      className="h-full"
      action={
        scopes.length > 0 ? (
          <span className="flex shrink-0 items-center gap-3 text-[12.5px]">
            {!without && <span className="hidden text-muted sm:inline">{t("Last 28 days", "28 derniers jours")}</span>}
            <Link href={href} className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
              {t("Open", "Ouvrir")} <ArrowRight size={13} aria-hidden />
            </Link>
          </span>
        ) : undefined
      }
    >
      <div className="@container">
        <div role="group" aria-label={t("Client", "Client")} className="flex gap-1 overflow-x-auto px-3 pt-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {scopes.length + missing.length > 1 && (
            <Story label={t("All", "Tous")} on={everyone} onClick={() => setPicked(ALL)}>
              <span className={cx("grid h-[56px] w-[56px] grid-cols-2 place-content-center place-items-center gap-[3px] rounded-full transition-colors", everyone ? "bg-white/[0.2]" : "bg-white/[0.08]")}>
                {[...scopes, ...missing].slice(0, 4).map((s) => (
                  <Face key={s.id} scope={s} size={19} />
                ))}
              </span>
            </Story>
          )}
          {scopes.map((s) => (
            <Story key={s.id} label={s.name} on={chosen?.id === s.id} onClick={() => setPicked(s.id)}>
              <Face scope={s} size={56} ring={chosen?.id === s.id || everyone ? "live" : "off"} />
            </Story>
          ))}
          {missing.map((c) => (
            <Story key={c.id} label={c.name} on={without?.id === c.id} off onClick={() => setPicked(c.id)}>
              <Face scope={c} size={56} ring={without?.id === c.id ? "live" : "off"} />
            </Story>
          ))}
        </div>

        {without ? (
          <NoStats action={<ConnectLink href={`/analytics?for=${without.id}`}>{t("Connect the pages", "Connecter les pages")}</ConnectLink>}>{t(`${without.name} hasn't connected any pages yet.`, `${without.name} n'a pas encore connecté ses pages.`)}</NoStats>
        ) : scopes.length === 0 ? (
          <NoStats action={<ConnectLink href="/analytics">{t("Connect pages", "Connecter des pages")}</ConnectLink>}>{t("No client's pages are connected yet.", "Aucune page de client n'est encore connectée.")}</NoStats>
        ) : chosen ? (
          <OneClient key={chosen.id} scope={chosen} />
        ) : (
          <EveryClient scopes={scopes} missing={missing} onPick={setPicked} />
        )}
      </div>
    </Panel>
  );
}

// A client's page picture; the studio's own pages take its mark when they have none.
function Face({ scope, ...look }: { scope: Pick<SocialScope, "id" | "name" | "face">; size: number; ring?: "live" | "off" }) {
  return <PageFace src={scope.face} name={scope.name} mark={scope.id === "studio" ? <BrandMark /> : undefined} {...look} />;
}

function ConnectLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-accent pr-5 pl-4 text-[14px] font-semibold text-accent-ink hover:brightness-105">
      <Plus size={16} strokeWidth={2.6} aria-hidden /> {children}
    </Link>
  );
}

// `off`: a client without connected pages, drawn fainter until it is picked.
function Story({ label, on, off, onClick, children }: { label: string; on: boolean; off?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className="group flex w-[76px] shrink-0 flex-col items-center gap-1.5 rounded-[16px] py-1 focus-visible:outline-2 focus-visible:outline-accent">
      <span className={cx("transition-[transform,opacity] duration-200 group-hover:scale-[1.05]", off && !on && "opacity-50 group-hover:opacity-100 group-focus-visible:opacity-100")}>{children}</span>
      <span className={cx("w-full truncate px-0.5 text-center text-[11.5px]", on ? "font-semibold text-ink" : "text-muted group-hover:text-ink")}>{label}</span>
    </button>
  );
}

function OneClient({ scope }: { scope: SocialScope }) {
  const t = useT();
  const [page, setPage] = useState<string | null>(null);
  const view = scope.views.find((v) => v.page === page) ?? scope.views[0];
  return (
    <>
      {(scope.views.length > 1 || scope.ended) && (
        <div className="flex items-center gap-1.5 overflow-x-auto px-4 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {scope.views.length > 1 && (
            <div role="group" aria-label={t("Page", "Page")} className="flex gap-1.5">
              {scope.views.map((v) => (
                <button
                  key={v.page ?? "all"}
                  type="button"
                  aria-pressed={v === view}
                  onClick={() => setPage(v.page)}
                  className={cx(chipLook(v === view), "h-8 text-[13px]", v.page && "!pl-1.5")}
                >
                  {v.kind && <PageGlyph kind={v.kind} size={20} />}
                  {v.page ? v.name : t("All pages", "Toutes les pages")}
                </button>
              ))}
            </div>
          )}
          {scope.ended && (
            <Link href={`/analytics/pages?for=${scope.id}`} className="ml-auto inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-warning-soft px-3 text-[12.5px] font-medium text-warning hover:underline">
              <TriangleAlert size={13} aria-hidden /> {t("Connect again", "Reconnecter")}
            </Link>
          )}
        </div>
      )}
    <div className={cx("grid gap-5 px-4 pt-3 pb-2", view.posts.length > 0 && "@min-[46rem]:grid-cols-[minmax(0,1fr)_minmax(0,316px)]")}>
      <div className="min-w-0">
        {!hasNumbers(view.headlines) ? (
          <NoStats title={t("No stats yet", "Aucune statistique pour l'instant")}>{t("The first numbers appear here as soon as they arrive.", "Les premiers chiffres s'affichent ici dès qu'ils arrivent.")}</NoStats>
        ) : (
          <>
            <Tiles tiles={view.tiles} tight className="@min-[34rem]:grid-cols-4" />
            <div className="mt-4">
              <Trends
                key={view.page ?? "all"}
                metrics={view.trends}
                labels={scope.labels}
                ticks={[0, Math.floor((scope.labels.length - 1) / 2), scope.labels.length - 1].map((at) => ({ at, label: scope.labels[at] }))}
                names={{ main: t("Last 28 days", "28 derniers jours"), usual: t("The 28 days before", "Les 28 jours d'avant"), before: true }}
                height={170}
                empty={t("The curve appears in a few days.", "La courbe apparaît dans quelques jours.")}
                describe={t("Per day over the last 28 days. Use the arrow keys to read each day.", "Par jour sur les 28 derniers jours. Utilisez les flèches pour lire chaque jour.")}
              />
            </div>
          </>
        )}
      </div>
      {view.posts.length > 0 && (
        <section className="min-w-0">
          <h3 className="mb-2.5 flex items-center justify-between text-[13px] font-semibold text-ink">
            {t("Most viewed", "Les plus vues")}
            <Link href={`/analytics?for=${scope.id}&tab=content${view.page ? `&p=${view.page}` : ""}`} className="text-[12.5px] font-medium text-accent hover:underline">
              {t("See all", "Tout voir")}
            </Link>
          </h3>
          <div className="grid grid-cols-3 gap-2 @min-[34rem]:grid-cols-6 @min-[46rem]:grid-cols-3">
            {view.posts.map((p) => (
              <PostTile key={p.id} post={p} small showPage={!view.page && scope.kinds.length > 1} />
            ))}
          </div>
        </section>
      )}
    </div>
    </>
  );
}

function EveryClient({ scopes, missing, onPick }: { scopes: SocialScope[]; missing: SocialHome["missing"]; onPick: (id: string) => void }) {
  const t = useT();
  const { compact, full } = numbers(t.lang);
  const cols = "@min-[40rem]:grid-cols-[minmax(0,1.5fr)_minmax(0,0.85fr)_minmax(0,0.95fr)_minmax(0,1.15fr)_40px_16px]";
  return (
    <div className="px-3 pt-3 pb-2">
      <div aria-hidden className={cx("hidden gap-4 px-3 pb-1.5 text-[11.5px] font-medium text-muted @min-[40rem]:grid", cols)}>
        <span>{t("Client", "Client")}</span>
        <span>{t("Followers", "Abonnés")}</span>
        <span>{t("Views", "Vues")}</span>
        <span />
        <span className="col-span-2">{t("Best", "Top")}</span>
      </div>
      <ul className="flex flex-col gap-1.5">
        {scopes.map((s) => {
          const together = s.views[0];
          const views = together.headlines.find((h) => h.key === "views");
          const followers = together.headlines.find((h) => h.key === "followers");
          const best = together.posts[0];
          return (
            <li key={s.id} className={cx("lg-row relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-[18px] px-3 py-2.5 transition-colors hover:bg-white/[0.08]", cols)}>
              <span className="flex min-w-0 items-center gap-3">
                <Face scope={s} size={40} />
                <span className="min-w-0">
                  {/* The whole line opens the client; the best post has its own link above it. */}
                  <button type="button" onClick={() => onPick(s.id)} className="block max-w-full truncate text-left text-[14.5px] font-semibold text-ink after:absolute after:inset-0 after:rounded-[18px] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-accent">
                    {s.name}
                  </button>
                  <span className="mt-0.5 flex items-center gap-1.5">
                    {s.kinds.map((k) => (
                      <PageGlyph key={k} kind={k} size={15} />
                    ))}
                    {s.ended && <span className="text-[11.5px] font-medium text-warning">{t("Connect again", "À reconnecter")}</span>}
                  </span>
                </span>
              </span>
              <span className="hidden items-baseline gap-2 @min-[40rem]:flex">
                <span className="font-display text-[19px] font-semibold tracking-[-0.02em] text-ink tabular-nums">{followers?.value != null ? compact(followers.value) : "·"}</span>
                {followers?.gained != null && followers.gained !== 0 && (
                  <span className={cx("text-[12.5px] font-semibold tabular-nums", followers.gained > 0 ? "text-success" : "text-danger")}>
                    {followers.gained > 0 ? "+" : "−"}
                    {full(Math.abs(followers.gained))}
                  </span>
                )}
              </span>
              <span className="flex items-center justify-end gap-2 @min-[40rem]:justify-start">
                <span className="font-display text-[19px] font-semibold tracking-[-0.02em] text-ink tabular-nums">{views?.value != null ? compact(views.value) : "·"}</span>
                <Delta change={views?.change ?? null} />
              </span>
              <span className="hidden @min-[40rem]:block">
                <TinySpark values={views?.lines[0]?.values ?? []} color="var(--line, #e64bc9)" wide />
              </span>
              <span className="hidden @min-[40rem]:block">
                {best && (
                  <Link href={postHref(best.id)} title={best.caption} aria-label={t(`Best post: ${best.caption}`, `Meilleure publication : ${best.caption}`)} className="relative z-10 block h-[50px] w-[38px] overflow-hidden rounded-[9px] bg-white/[0.07] transition-transform hover:scale-[1.08] focus-visible:outline-2 focus-visible:outline-accent">
                    <PostPicture src={best.picture} caption={best.caption} kind={best.kind} seed={best.id} words={false} />
                  </Link>
                )}
              </span>
              <ChevronRight size={16} aria-hidden className="hidden text-muted @min-[40rem]:block" />
            </li>
          );
        })}
        {missing.slice(0, MISSING_SHOWN).map((c) => (
          <li key={c.id} className="lg-row relative flex items-center gap-3 rounded-[18px] px-3 py-2.5 transition-colors hover:bg-white/[0.08]">
            <span className="opacity-60">
              <Face scope={c} size={40} />
            </span>
            <button type="button" onClick={() => onPick(c.id)} className="min-w-0 flex-1 truncate text-left text-[14.5px] font-semibold text-ink after:absolute after:inset-0 after:rounded-[18px] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-accent">
              {c.name}
            </button>
            <span className="shrink-0 text-[13px] text-muted">{t("No stats", "Aucune statistique")}</span>
            <ChevronRight size={16} aria-hidden className="hidden text-muted @min-[40rem]:block" />
          </li>
        ))}
      </ul>
      {missing.length > MISSING_SHOWN && (
        <Link href="/analytics" className="mt-2 inline-block px-3 text-[12.5px] font-medium text-accent hover:underline">
          {t(`${missing.length - MISSING_SHOWN} more without stats`, missing.length - MISSING_SHOWN === 1 ? "1 autre sans statistiques" : `${missing.length - MISSING_SHOWN} autres sans statistiques`)}
        </Link>
      )}
    </div>
  );
}

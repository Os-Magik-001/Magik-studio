import { ExternalLink, RotateCw, Trash2 } from "lucide-react";
import { asReferenceBreakdown, asReferenceStats } from "@/lib/agent-types";
import { focusLabel, PLATFORM_LABEL, type ReferencePlatform } from "@/lib/reference-links";
import { Badge, cx } from "@/components/ui";
import { removeReference, retryReference } from "@/app/actions/references";
import { friendlyError } from "@/lib/errors";
import { getT } from "@/lib/i18n-server";
import type { T } from "@/lib/i18n";
import { progressText } from "@/lib/progress";

export type ReferenceItem = {
  id: string;
  video_id: string | null;
  url: string;
  platform: string;
  focus: string[];
  note: string | null;
  status: "queued" | "running" | "done" | "failed";
  progress: string | null;
  error: string | null;
  watched: boolean;
  title: string | null;
  owner: string | null;
  duration: number | null;
  stats: unknown;
  analysis: unknown;
  sheets: string[];
};

const compact = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));

// The studio's references with what the engine made of each. `scoped` marks the ones that
// belong to the whole client (on a video's page). A server component.
export async function ReferenceList({ items, sheetUrls, scoped = false }: { items: ReferenceItem[]; sheetUrls: Map<string, string>; scoped?: boolean }) {
  if (!items.length) return null;
  const t = await getT();
  const platform = (p: string) => (PLATFORM_LABEL[p as ReferencePlatform] ? t(PLATFORM_LABEL[p as ReferencePlatform]) : null);
  return (
    <ul className="flex flex-col gap-3">
      {items.map((r) => {
        const b = asReferenceBreakdown(r.analysis);
        const s = asReferenceStats(r.stats);
        const sheet = r.sheets[0] ? sheetUrls.get(r.sheets[0]) : undefined;
        const facts = [
          r.duration && `${r.duration} s`,
          s?.cutsPerSecond != null && t(`${s.cutsPerSecond} cuts/s`, `${s.cutsPerSecond} coupes/s`),
          s?.medianShot != null && t(`shots ~${s.medianShot} s`, `plans ~${s.medianShot} s`),
          s?.wordsPerMinute != null && t(`${s.wordsPerMinute} wpm`, `${s.wordsPerMinute} mots/min`),
          s?.bpm && `${s.bpm} BPM`,
          s?.plays && t(`${compact(s.plays)} plays`, `${compact(s.plays)} vues`),
        ].filter(Boolean);
        return (
          <li key={r.id} className="flex gap-3 rounded-2xl border border-line bg-black/20 p-3">
            <a
              href={r.url}
              target="_blank"
              rel="noreferrer"
              className="relative block h-[76px] w-[58px] shrink-0 overflow-hidden rounded-xl bg-surface-2 @min-[40rem]:h-[104px] @min-[40rem]:w-[78px]"
              aria-label={t(`Open the reference on ${platform(r.platform) ?? "its site"}`, `Ouvrir la référence sur ${platform(r.platform) ?? "son site"}`)}
            >
              {sheet ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={sheet} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full items-center justify-center text-[11px] font-medium text-muted">{platform(r.platform) ?? t(PLATFORM_LABEL.other)}</span>
              )}
              {(r.status === "queued" || r.status === "running") && <span className="absolute inset-x-0 bottom-0 h-0.5 animate-pulse bg-accent" aria-hidden />}
            </a>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">{platform(r.platform) ?? t(PLATFORM_LABEL.other)}</Badge>
                <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1 text-[13px] font-medium text-ink hover:text-accent">
                  <span className="truncate">{[r.owner, r.title].filter(Boolean).join(" · ") || r.url.replace(/^https?:\/\/(www\.)?/, "")}</span>
                  <ExternalLink size={12} className="shrink-0" aria-hidden />
                </a>
                {scoped && !r.video_id && <Badge tone="accent">{t("All videos", "Toutes les vidéos")}</Badge>}
              </div>
              <Status r={r} watchedFacts={facts as string[]} t={t} />
              {(r.focus.length > 0 || r.note) && (
                <p className="text-xs text-ink-2">
                  {r.focus.length > 0 && (
                    <span className="text-muted">
                      {t("Take: ", "À retenir : ")}
                      {r.focus.map((f) => t(focusLabel(f))).join(", ")}.{" "}
                    </span>
                  )}
                  {r.note}
                </p>
              )}
              {b && (
                <details className="group text-[13px]">
                  <summary className="cursor-pointer text-xs font-medium text-accent">{t("What the agents take from it", "Ce que les agents en retiennent")}</summary>
                  <div className="mt-2 flex flex-col gap-2 text-ink-2">
                    <p>{b.summary}</p>
                    <p>
                      <span className="text-muted">{t("Hook: ", "Accroche : ")}</span>
                      {b.hook}
                    </p>
                    {b.borrow.length > 0 && (
                      <ul className="list-disc space-y-0.5 pl-5">
                        {b.borrow.map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ul>
                    )}
                    {b.avoid.length > 0 && (
                      <p className="text-xs text-muted">
                        {t("Not copied: ", "Pas repris : ")}
                        {b.avoid.join(" · ")}
                      </p>
                    )}
                  </div>
                </details>
              )}
            </div>
            <div className="flex shrink-0 flex-col items-end gap-2">
              <form action={removeReference}>
                <input type="hidden" name="referenceId" value={r.id} />
                <button aria-label={t("Remove this reference", "Retirer cette référence")} className="p-1 text-muted hover:text-danger">
                  <Trash2 size={14} />
                </button>
              </form>
              {r.status === "failed" && (
                <form action={retryReference}>
                  <input type="hidden" name="referenceId" value={r.id} />
                  <button aria-label={t("Try this reference again", "Réessayer cette référence")} className="p-1 text-muted hover:text-accent">
                    <RotateCw size={14} />
                  </button>
                </form>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Status({ r, watchedFacts, t }: { r: ReferenceItem; watchedFacts: string[]; t: T }) {
  const line = "flex flex-wrap items-center gap-x-2 text-xs";
  if (r.status === "queued") return <p className={cx(line, "text-muted")}>{t("Waiting for the engine to watch it", "En attente du visionnage par le moteur")}</p>;
  if (r.status === "running")
    return (
      <p className={cx(line, "text-accent")}>
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" aria-hidden />
        {progressText(r.progress, t.lang) ?? t("Watching it", "Visionnage")}…
      </p>
    );
  if (r.status === "failed") return <p className={cx(line, "text-danger")}>{friendlyError(r.error, t.lang) ?? t("The engine couldn't open it.", "Le moteur n'a pas pu l'ouvrir.")}</p>;
  if (!r.watched && !asReferenceBreakdown(r.analysis))
    return <p className={cx(line, "text-muted")}>{friendlyError(r.error, t.lang) ?? t("Link only: the agents use the title and your note.", "Lien seulement : les agents utilisent le titre et votre note.")}</p>;
  return (
    <p className={cx(line, "text-success")}>
      {r.watched ? t("Watched", "Regardée") : t("Looked at", "Consultée")}
      {watchedFacts.map((f) => (
        <span key={f} className="text-muted">
          · {f}
        </span>
      ))}
    </p>
  );
}

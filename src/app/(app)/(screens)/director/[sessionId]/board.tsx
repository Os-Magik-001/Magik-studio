import { Download } from "lucide-react";
import { cx } from "@/components/ui";
import { getT } from "@/lib/i18n-server";
import { plural, l } from "@/lib/i18n";
import { takeWords } from "@/lib/director/judge";
import type { Plan, Shot, Take } from "@/lib/director/types";

type Clip = { shot: Shot; index: number; take: Take | null; name: string; url: string | null };

// The footage, sorted: a column per beat of the story, a row per place, each clip with what it
// reads as, how long it is, and the name it downloads under.
export async function Board({ plan, clips, done }: { plan: Plan; clips: Clip[]; done: boolean }) {
  const t = await getT();
  const secs = (v: number | null | undefined) => (v == null ? "?" : t(`${v.toFixed(1)}s`, `${v.toFixed(1).replace(".", ",")} s`));
  const places = [...new Set(plan.shots.map((s) => s.place))];
  const clipCount = (beatId: string) => {
    const n = clips.filter((c) => c.shot.beat === beatId && c.take).length;
    return `${n} ${plural(t.lang, n, l("clip", "clip"), l("clips", "clips"))}`;
  };
  return (
    <section className="mt-8" aria-labelledby="board-title">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
        <h2 id="board-title" className="text-[17px] font-semibold text-ink">
          {done ? t("Your footage, sorted", "Vos images, classées") : t("Kept so far", "Clips gardés jusqu'ici")}
        </h2>
        <p className="text-[13px] text-muted">{t("By beat and by place, each clip named for the edit.", "Par étape et par lieu, chaque clip nommé pour le montage.")}</p>
      </div>
      <div className="overflow-x-auto">
        <div className="grid min-w-[560px] gap-x-3 gap-y-2" style={{ gridTemplateColumns: `92px repeat(${plan.story.beats.length}, minmax(0, 1fr))` }}>
          <span />
          {plan.story.beats.map((beat) => (
            <p key={beat.id} className="border-b border-accent/40 pb-1.5 text-[11.5px] font-semibold tracking-[0.12em] text-ink-2 uppercase">
              {beat.name} <span className="ml-1 font-normal tracking-normal text-muted normal-case">{clipCount(beat.id)}</span>
            </p>
          ))}
          {places.map((place) => (
            <div key={place} className="contents">
              <p className="pt-2 text-[12.5px] text-muted">{place}</p>
              {plan.story.beats.map((beat) => (
                <ul key={beat.id} className="flex flex-col gap-2 pt-1">
                  {clips
                    .filter((c) => c.shot.place === place && c.shot.beat === beat.id)
                    .map((c) => (
                      <li key={c.shot.id} className={cx("flex items-center gap-2.5 rounded-[12px] p-1.5", c.take ? "bg-white/[0.045]" : "opacity-45")}>
                        <span className="h-[52px] w-[30px] shrink-0 overflow-hidden rounded-[6px] bg-white/[0.07]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {c.take?.thumb && <img src={c.take.thumb} alt="" className="h-full w-full object-cover" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-medium text-ink">{c.shot.feeling}</span>
                          <span className="block truncate text-[11.5px] text-muted">
                            {c.take ? `${secs(c.take.seconds)} · ${c.shot.title}` : `${t("To film", "À filmer")} · ${c.shot.title}`}
                            {c.take?.note ? ` · ${takeWords(c.take.note, t.lang)}` : ""}
                          </span>
                          {c.take && <span className="block truncate font-mono text-[10.5px] text-muted">{c.name}</span>}
                        </span>
                        {c.url && (
                          <a href={c.url} aria-label={t(`Download ${c.name}`, `Télécharger ${c.name}`)} title={t(`Download ${c.name}`, `Télécharger ${c.name}`)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-white/10 hover:text-ink">
                            <Download size={15} aria-hidden />
                          </a>
                        )}
                      </li>
                    ))}
                </ul>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

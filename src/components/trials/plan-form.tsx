"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Clock, Film, Hand, LoaderCircle, Scissors, Sparkles, Trash2, Zap } from "lucide-react";
import { makeOpening, planTrial, removeOpening } from "@/app/actions/trials";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AutoRefresh } from "@/components/auto-refresh";
import { useT } from "@/components/i18n";
import { Button, Input, Textarea, buttonClass, cx } from "@/components/ui";
import { CAPTION_MAX, captionFits } from "@/lib/trials/rules";
import type { OpeningView, VideoToTry } from "@/lib/trials/data";
import { mark, startName } from "@/lib/trials/words";
import { Cover, Letter, useKept } from "./kit";

// Planning a trial, one question per page: its starts, its words and cover, its hour, and what
// comes after.

const LETTERS = "ABCD";
const BIG = "h-14 rounded-[18px]! px-5! text-[18px]!";

export function PlanForm({ account, video, day, back }: { account: { id: string; handle: string; followers: number | null; zone: string }; video: VideoToTry; day: string; back: string }) {
  const t = useT();
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<string[]>(["whole"]);
  const [caption, setCaption] = useState(video.caption);
  const [cover, setCover] = useState(video.picked ?? "");
  const [when, setWhen] = useState<"now" | "later">("later");
  const [after, setAfter] = useState<"auto" | "manual">("auto");
  const titles = [t("How does it start?", "Comment commence-t-il ?"), t("Its caption and cover", "Sa légende et sa couverture"), t("When does it go out?", "Quand part-il ?"), t("And if it does well?", "Et s'il marche bien ?")];
  // Always in the order shown, so a start keeps its letter.
  const order = ["whole", ...video.openings.filter((o) => o.status !== "failed").map((o) => o.id)];
  const chosen = order.filter((s) => picked.includes(s));
  const making = video.openings.some((o) => o.status === "queued" || o.status === "running");
  const url = video.covers.find((c) => c.id === cover)?.url ?? null;
  // The video being played, and where it is: another start is made from there.
  const player = useRef<HTMLVideoElement>(null);
  const [at, setAt] = useState(0);
  const [seconds, setSeconds] = useState(video.seconds ?? 0);
  const [watch, setWatch] = useState<{ id: string; url: string } | null>(null);
  const [film, renewFilm] = useKept(watch?.url ?? video.video);
  const top = useRef<HTMLElement>(null);
  const turn = (to: number) => {
    setPage(to);
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start", behavior: "instant" }));
  };
  const go = page === 0 ? chosen.length > 0 : page === 1 ? captionFits(caption) : true;

  return (
    <section ref={top} className="lg mx-auto grid scroll-mt-32 w-full max-w-[1040px] grid-cols-[minmax(0,1fr)] gap-7 rounded-[34px] p-5 @min-[46rem]:grid-cols-[226px_minmax(0,1fr)] @min-[46rem]:gap-9 @min-[46rem]:p-8">
      {making && <AutoRefresh seconds={8} />}
      <div className={cx("mx-auto w-[196px] @min-[46rem]:mx-0 @min-[46rem]:block @min-[46rem]:w-full", page > 1 && "hidden")}>
        <div className="trial-phone" hidden={page !== 0}>
          {film ? (
            <video
              key={watch?.id ?? "whole"}
              ref={watch ? undefined : player}
              src={film}
              onError={renewFilm}
              controls
              playsInline
              preload="metadata"
              className="absolute inset-0 h-full w-full bg-black object-contain"
              onTimeUpdate={(e) => !watch && setAt(e.currentTarget.currentTime)}
              onSeeked={(e) => !watch && setAt(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => !watch && Number.isFinite(e.currentTarget.duration) && setSeconds(e.currentTarget.duration)}
            />
          ) : (
            <Film size={30} aria-hidden className="m-auto text-white/40" />
          )}
        </div>
        {page > 0 && <ReelPreview cover={url} video={video.video} handle={account.handle} caption={caption} />}
      </div>
      <div className="flex min-w-0 flex-col">
      <div aria-hidden className="mb-6 flex gap-2">
        {titles.map((_, i) => (
          <span key={i} className={cx("h-1.5 w-14 rounded-full transition-colors", i <= page ? "bg-accent" : "bg-white/[0.12]")} />
        ))}
      </div>
      <h2 className="prod-title is-wide text-ink">{titles[page]}</h2>

      <ActionForm action={planTrial} className="mt-6 flex flex-1 flex-col [&>p]:mt-5 [&>p]:text-[16px]">
        <input type="hidden" name="accountId" value={account.id} />
        <input type="hidden" name="videoId" value={video.id} />
        <input type="hidden" name="cover" value={cover} />
        <input type="hidden" name="when" value={when} />
        <input type="hidden" name="graduation" value={after} />
        {chosen.map((s) => (
          <input key={s} type="hidden" name="start" value={s} />
        ))}

        <div hidden={page !== 0}>
          <Starts
            video={video}
            chosen={chosen}
            toggle={(id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))}
            made={(id) => setPicked((p) => (p.includes(id) ? p : [...p, id]))}
            at={at}
            seconds={seconds}
            moment={() => player.current?.currentTime ?? at}
            watch={watch}
            onWatch={setWatch}
          />
        </div>

        <div hidden={page !== 1}>
          <div className="flex min-w-0 flex-col gap-6">
            <div>
              <label htmlFor="trial-caption" className="text-[17px] font-semibold text-ink">
                {t("Caption", "Légende")}
              </label>
              <Textarea id="trial-caption" name="caption" rows={5} value={caption} onChange={(e) => setCaption(e.target.value)} className="mt-2.5 rounded-[20px]! p-4! text-[17px]! leading-relaxed!" />
              <p className={cx("mt-1.5 text-right text-[14px] tabular-nums", captionFits(caption) ? "text-muted" : "text-danger")}>
                {caption.length.toLocaleString(t.lang === "fr" ? "fr-CA" : "en-CA")} / {CAPTION_MAX.toLocaleString(t.lang === "fr" ? "fr-CA" : "en-CA")}
              </p>
            </div>
            {video.covers.length > 0 && (
              <fieldset>
                <legend className="text-[17px] font-semibold text-ink">{t("Cover", "Couverture")}</legend>
                <div className="mt-3 flex gap-3 overflow-x-auto p-1 pb-2">
                  {video.covers.map((c, i) => (
                    <PickCover key={c.id} on={cover === c.id} label={t(`Cover ${i + 1}`, `Couverture ${i + 1}`)} onPick={() => setCover(c.id)}>
                      <Cover cover={c.url} video={null} className="h-[114px] w-[64px] rounded-[14px]" />
                    </PickCover>
                  ))}
                  <PickCover on={!cover} label={t("First image of the video", "Première image de la vidéo")} onPick={() => setCover("")}>
                    <Cover cover={null} video={video.video} className="h-[114px] w-[64px] rounded-[14px]" />
                  </PickCover>
                </div>
              </fieldset>
            )}
          </div>
        </div>

        <div hidden={page !== 2} className="grid gap-3.5">
          <Tile on={when === "later"} onPick={() => setWhen("later")} icon={<Clock size={25} />} title={t("At the hour I pick", "À l'heure que je choisis")} line={t("Within about a quarter of an hour", "À un quart d'heure près")} />
          {when === "later" && (
            <div className="flex flex-wrap gap-3 pb-2 pl-1">
              <Input type="date" name="day" defaultValue={day} required aria-label={t("Day", "Jour")} className={cx(BIG, "w-[210px]!")} />
              <Input type="time" name="time" defaultValue="18:00" required aria-label={t("Hour", "Heure")} className={cx(BIG, "w-[150px]!")} />
            </div>
          )}
          <Tile on={when === "now"} onPick={() => setWhen("now")} icon={<Zap size={25} />} title={t("Now", "Maintenant")} line={t("In a minute or two", "Dans une minute ou deux")} />
        </div>

        <div hidden={page !== 3} className="grid gap-3.5">
          <Tile on={after === "auto"} onPick={() => setAfter("auto")} icon={<Sparkles size={25} />} title={t("Instagram shows it to everyone", "Instagram le montre à tous")} line={t("On its own, if it does well in three days", "Tout seul, s'il marche bien en trois jours")} />
          <Tile on={after === "manual"} onPick={() => setAfter("manual")} icon={<Hand size={25} />} title={t("I decide", "Je décide")} line={t("I'm told after three days, and share it in the Instagram app", "On me prévient après trois jours, et je le partage dans l'app Instagram")} />
          {chosen.length > 1 && (
            <p className="mt-3 flex flex-wrap items-center gap-2 text-[17px] text-ink-2">
              {chosen.map((s, i) => (
                <Letter key={s}>{LETTERS[i]}</Letter>
              ))}
              {t("go out together, to compare them.", "partent ensemble, pour les comparer.")}
            </p>
          )}
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-8">
          {page > 0 ? (
            <Button type="button" variant="ghost" onClick={() => turn(page - 1)}>
              <ArrowLeft size={18} aria-hidden /> {t("Back", "Retour")}
            </Button>
          ) : (
            <a href={back} className={buttonClass("ghost")}>
              <ArrowLeft size={18} aria-hidden /> {t("Another video", "Une autre vidéo")}
            </a>
          )}
          {page < 3 ? (
            <button
              type="button"
              disabled={!go}
              className={cx(buttonClass("primary"), "prod-cta")}
              onClick={(e) => {
                for (const f of e.currentTarget.closest("form")!.querySelectorAll<HTMLInputElement>('input[type="date"], input[type="time"]')) if (page === 2 && !f.reportValidity()) return;
                turn(page + 1);
              }}
            >
              {t("Continue", "Continuer")} <ArrowRight size={19} aria-hidden />
            </button>
          ) : (
            <SubmitButton className="prod-cta" pendingText={t("One moment…", "Un instant…")}>
              {when === "now" ? t("Post the trial", "Publier l'essai") : t("Plan the trial", "Planifier l'essai")}
            </SubmitButton>
          )}
        </div>
      </ActionForm>
      </div>
    </section>
  );
}

function Tile({ on, onPick, icon, title, line }: { on: boolean; onPick: () => void; icon: ReactNode; title: string; line: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPick} className={cx("trial-tile lg-row", on && "is-on")}>
      <span aria-hidden className="trial-tile-icon">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[20px] font-semibold tracking-[-0.02em] text-ink">{title}</span>
        <span className="block text-[16px] text-muted">{line}</span>
      </span>
      <span aria-hidden className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors", on ? "bg-accent text-accent-ink" : "shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.25)]")}>{on && <Check size={18} strokeWidth={2.8} />}</span>
    </button>
  );
}
export { Tile as ChoiceTile };

function PickCover({ on, label, onPick, children }: { on: boolean; label: string; onPick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} aria-label={label} onClick={onPick} className={cx("relative shrink-0 rounded-[18px] transition-shadow", on ? "shadow-[0_0_0_3px_var(--accent)]" : "opacity-75 hover:opacity-100")}>
      {children}
    </button>
  );
}

// The reel as people will meet it.
function ReelPreview({ cover, video, handle, caption }: { cover: string | null; video: string | null; handle: string; caption: string }) {
  const first = caption.split("\n").find((x) => x.trim()) ?? "";
  return (
    <div className="trial-phone">
      <Cover cover={cover} video={video} className="absolute! inset-0 h-full w-full rounded-none!" />
      <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 to-transparent p-4 pt-16 text-white">
        <p className="truncate text-[15px] font-semibold">{handle}</p>
        <p className="line-clamp-2 text-[13.5px] leading-snug text-white/85">{first}</p>
      </div>
    </div>
  );
}

// The starts to try: the whole video, and up to three others made from it.
function Starts({ video, chosen, toggle, made, at, seconds, moment, watch, onWatch }: { video: VideoToTry; chosen: string[]; toggle: (id: string) => void; made: (id: string) => void; at: number; seconds: number; moment: () => number; watch: { id: string } | null; onWatch: (w: { id: string; url: string } | null) => void }) {
  const t = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const others = video.openings;
  const full = others.filter((o) => o.status !== "failed").length >= 3;

  const send = (action: typeof makeOpening, fields: Record<string, string>, then?: (id: string) => void) =>
    start(async () => {
      const data = new FormData();
      for (const [k, v] of Object.entries(fields)) data.set(k, v);
      const said = await action({}, data);
      setError(said.ok ? null : (said.error ?? null));
      if (said.ok) {
        const id = said.data?.id;
        if (then && typeof id === "string") then(id);
        router.refresh();
      }
    });
  const make = (kind: "start" | "moment") => send(makeOpening, { videoId: video.id, kind, from: String(moment()), seconds: String(seconds) }, made);

  const row = (id: string, name: string, o?: OpeningView) => {
    const on = chosen.includes(id);
    const working = o?.status === "queued" || o?.status === "running";
    const failed = o?.status === "failed";
    return (
      <li key={id} className={cx("trial-tile lg-row", on && "is-on")}>
        <button type="button" aria-pressed={on} aria-label={name} disabled={failed} onClick={() => toggle(id)} className="flex min-w-0 flex-1 items-center gap-4 text-left disabled:opacity-60">
          {on ? <Letter size={38}>{LETTERS[chosen.indexOf(id)] ?? "D"}</Letter> : <span aria-hidden className="h-[38px] w-[38px] shrink-0 rounded-full shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.25)]" />}
          <span className="min-w-0">
            <span className="block truncate text-[18px] font-semibold text-ink">{name}</span>
            <span className={cx("flex items-center gap-1.5 text-[15px]", failed ? "text-danger" : "text-muted")}>
              {working && <LoaderCircle size={14} className="animate-spin" aria-hidden />}
              {failed ? t("Couldn't be made", "Création impossible") : working ? t("Being made…", "En préparation…") : (o ? o.seconds : seconds) ? mark((o ? o.seconds : seconds) ?? 0) : ""}
            </span>
          </span>
        </button>
        {o?.video && (
          <button type="button" className="crm-chip" onClick={() => onWatch(watch?.id === id ? null : { id, url: o.video! })}>
            {watch?.id === id ? t("Whole video", "Vidéo entière") : t("Watch", "Voir")}
          </button>
        )}
        {o && (
          <button type="button" disabled={busy} aria-label={t("Remove this start", "Retirer ce début")} title={t("Remove this start", "Retirer ce début")} className="crm-chip w-[42px] px-0!" onClick={() => send(removeOpening, { openingId: id })}>
            <Trash2 size={17} aria-hidden />
          </button>
        )}
      </li>
    );
  };

  return (
      <div className="flex min-w-0 flex-col gap-3">
        <ul className="grid gap-3">
          {row("whole", t("The whole video", "La vidéo entière"))}
          {others.map((o) => row(o.id, startName(o.kind, o.from, t), o))}
        </ul>
        {!full && !watch && (
          <div className="rounded-[24px] p-5 shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.12)]">
            <p className="text-[18px] font-semibold text-ink">{t("Try another start", "Essayer un autre début")}</p>
            <p className="mt-1 text-[16px] text-muted">{at < 0.3 ? t("Play the video, and pause at the moment you want.", "Lancez la vidéo, et mettez pause au moment voulu.") : t(`You are at ${mark(at)}.`, `Vous êtes à ${mark(at)}.`)}</p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Button type="button" disabled={busy || at < 0.3} onClick={() => make("start")}>
                <Scissors size={17} aria-hidden /> {t("Start here", "Commencer ici")}
              </Button>
              <Button type="button" disabled={busy || at < 0.3} onClick={() => make("moment")}>
                <Sparkles size={17} aria-hidden /> {t("Show this moment first", "Montrer ce moment en premier")}
              </Button>
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="text-[16px] text-danger">
            {error}
          </p>
        )}
      </div>
  );
}

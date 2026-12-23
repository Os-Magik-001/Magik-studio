"use client";

import { createContext, use, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { TzOffset } from "@/components/field";
import { useT } from "@/components/i18n";
import { useHydrated } from "@/components/local-date";
import { Split, ctaClass, quietClass, type Head, type How } from "@/components/production/frame";
import { People } from "@/components/production/plan-step";
import { useTop } from "@/components/production/stage";
import { MonthGrid, TicketScene } from "@/components/production/scenes";
import { Input, cx } from "@/components/ui";
import { scheduleShootDay } from "@/app/actions/production";
import { localeOf } from "@/lib/i18n";

// One shoot day for several videos, asked one question at a time: which videos, which day, then
// the hour, then the place. The ticket beside it fills as they answer. When a shoot is already
// booked and videos are left over, its ticket (`booked`) shows first.

const More = createContext<() => void>(() => {});

// On the booked ticket: plan the videos left over.
export function BookMore({ children }: { children: ReactNode }) {
  const open = use(More);
  return (
    <button type="button" onClick={open} className={quietClass}>
      <Plus size={16} aria-hidden /> {children}
    </button>
  );
}

type Person = { id: string; name: string };
const pad = (n: number) => String(n).padStart(2, "0");
const HOURS = ["08:00", "09:00", "10:00", "11:00", "13:00", "14:00", "15:00", "17:00"];

export function ShootStep({
  head,
  how,
  howLabel,
  clientId,
  videos,
  videographers,
  isAdmin,
  defaultVideographer,
  booked,
}: {
  head: Head;
  how: How;
  howLabel: string;
  clientId: string;
  videos: { id: string; title: string; approved: boolean; videographer: string | null }[];
  videographers: Person[];
  isAdmin: boolean;
  defaultVideographer: string;
  booked?: ReactNode;
}) {
  const t = useT();
  const locale = localeOf(t.lang);
  // The calendar is the person's own: drawn once their clock is known.
  const ready = useHydrated();
  const [page, setPage] = useState<"booked" | "videos" | "day" | "hour" | "place">(booked ? "booked" : videos.length > 1 ? "videos" : "day");
  const top = useTop(page);
  const [picked, setPicked] = useState(() => new Set(videos.filter((v) => v.approved || videos.length === 1).map((v) => v.id)));
  const [day, setDay] = useState<string | null>(null);
  const [from, setFrom] = useState("09:00");
  const [to, setTo] = useState("");
  const [place, setPlace] = useState("");
  const [needs, setNeeds] = useState("");
  const [who, setWho] = useState(defaultVideographer);
  const [shift, setShift] = useState(0);
  const chosen = videos.filter((v) => picked.has(v.id));
  const n = chosen.length;
  const count = t(`${n} ${n === 1 ? "video" : "videos"}`, `${n} ${n <= 1 ? "vidéo" : "vidéos"}`);

  const now = new Date();
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const shown = new Date(now.getFullYear(), now.getMonth() + shift, 1);
  const date = day ? new Date(`${day}T12:00:00`) : null;
  const time = (hm: string) => new Date(`2027-01-01T${hm}:00`).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  const arrow = "flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.07] text-ink hover:bg-white/[0.14] disabled:opacity-25";

  const back = (to: typeof page) => (
    <button type="button" onClick={() => setPage(to)} className={quietClass}>
      <ArrowLeft size={16} aria-hidden /> {t("Back", "Retour")}
    </button>
  );

  if (page === "booked") {
    return (
      <More value={() => setPage(videos.length > 1 ? "videos" : "day")}>
        {top}
        {booked}
      </More>
    );
  }

  if (page === "videos") {
    return (
      <Split
        head={head}
        title={t("What do we film?", "On filme quoi ?")}
        line={t("Several videos can share the same day.", "Plusieurs vidéos peuvent partager la même journée.")}
        how={how}
        howLabel={howLabel}
        scene={
          <ul className="flex max-h-[440px] flex-col gap-2.5 overflow-y-auto p-1">
            {videos.map((v) => {
              const on = picked.has(v.id);
              return (
                <li key={v.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setPicked((p) => {
                        const next = new Set(p);
                        if (!next.delete(v.id)) next.add(v.id);
                        return next;
                      })
                    }
                    className={cx("lg flex w-full items-center gap-4 rounded-[22px] p-4 text-left", !on && "opacity-60 hover:opacity-90")}
                  >
                    <span aria-hidden className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", on ? "bg-accent text-accent-ink" : "shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.3)]")}>
                      {on && <Check size={18} strokeWidth={3} />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[17px] font-semibold tracking-[-0.012em] text-ink">{v.title}</span>
                      {!v.approved && <span className="block text-[14px] text-warning">{t("Script not approved yet", "Script pas encore approuvé")}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        }
      >
        {top}
        <button type="button" disabled={!n} onClick={() => setPage("day")} className={ctaClass()}>
          {t(`Film ${count}`, `Filmer ${count}`)} <ArrowRight size={19} strokeWidth={2.4} aria-hidden />
        </button>
        {booked && back("booked")}
      </Split>
    );
  }

  if (page === "day") {
    return (
      <Split
        head={head}
        title={t("Which day?", "Quel jour ?")}
        line={date ? <span className="inline-block text-[22px] font-semibold text-ink first-letter:uppercase">{date.toLocaleDateString(locale, { weekday: "long", month: "long", day: "numeric" })}</span> : t(`${count} to film.`, `${count} à filmer.`)}
        how={how}
        howLabel={howLabel}
        scene={
          ready ? (
            <MonthGrid
              year={shown.getFullYear()}
              month={shown.getMonth()}
              locale={locale}
              from={today}
              picked={day}
              onPick={setDay}
              head={
                <span className="flex gap-1.5">
                  <button type="button" className={arrow} disabled={shift <= 0} onClick={() => setShift(shift - 1)} aria-label={t("Previous month", "Mois précédent")}>
                    <ChevronLeft size={20} aria-hidden />
                  </button>
                  <button type="button" className={arrow} disabled={shift >= 11} onClick={() => setShift(shift + 1)} aria-label={t("Next month", "Mois suivant")}>
                    <ChevronRight size={20} aria-hidden />
                  </button>
                </span>
              }
            />
          ) : (
            <div className="min-h-[420px]" />
          )
        }
      >
        {top}
        <button type="button" disabled={!day} onClick={() => setPage("hour")} className={ctaClass()}>
          {t("This day", "Ce jour-là")} <ArrowRight size={19} strokeWidth={2.4} aria-hidden />
        </button>
        {videos.length > 1 ? back("videos") : booked && back("booked")}
      </Split>
    );
  }

  const ticket = (
    <TicketScene
      day={date?.getDate() ?? ""}
      month={date?.toLocaleDateString(locale, { month: "long" }) ?? ""}
      time={to ? `${time(from)} – ${time(to)}` : time(from)}
      place={place || null}
      who={videographers.find((p) => p.id === who)?.name}
      videos={count}
    />
  );

  if (page === "hour") {
    return (
      <Split head={head} title={t("What time?", "À quelle heure ?")} scene={ticket}>
        {top}
        <div role="radiogroup" aria-label={t("Starts at", "Début")} className="grid w-full max-w-[30rem] grid-cols-4 gap-2">
          {HOURS.map((h) => (
            <button key={h} type="button" role="radio" aria-checked={from === h} onClick={() => setFrom(h)} className={cx("h-12 rounded-[16px] text-[16px] font-semibold tabular-nums", from === h ? "bg-accent text-accent-ink" : "bg-white/[0.07] text-ink shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.14)] hover:bg-white/[0.13]")}>
              {time(h)}
            </button>
          ))}
        </div>
        <div className="grid w-full max-w-[30rem] grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink-2">
            {t("Or exactly", "Ou précisément")}
            <Input type="time" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} className="h-12 text-[16px]" />
          </label>
          <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink-2">
            {t("Until (optional)", "Jusqu'à (facultatif)")}
            <Input type="time" value={to} onChange={(e) => setTo(e.target.value)} className="h-12 text-[16px]" />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setPage("place")} className={ctaClass()}>
            {t(`At ${time(from)}`, `À ${time(from)}`)} <ArrowRight size={19} strokeWidth={2.4} aria-hidden />
          </button>
          {back("day")}
        </div>
      </Split>
    );
  }

  return (
    <Split head={head} title={t("Where?", "Où ça ?")} scene={ticket}>
      {top}
      <ActionForm action={scheduleShootDay} className="flex w-full max-w-[32rem] flex-col gap-4">
        <input type="hidden" name="clientId" value={clientId} />
        {chosen.map((v) => (
          <input key={v.id} type="hidden" name="video" value={v.id} />
        ))}
        <input type="hidden" name="startsAt" value={`${day}T${from}`} readOnly />
        <input type="hidden" name="endsAt" value={to ? `${day}T${to}` : ""} readOnly />
        <TzOffset />
        <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink-2">
          {t("Place", "Lieu")}
          <Input name="location" value={place} onChange={(e) => setPlace(e.target.value)} placeholder={t("At the client's, 4321 rue Saint-Denis", "Chez le client, 4321 rue Saint-Denis")} className="h-12 text-[16px]" />
        </label>
        <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink-2">
          {t("To bring (optional)", "À apporter (facultatif)")}
          <Input name="needs" value={needs} onChange={(e) => setNeeds(e.target.value)} placeholder={t("Two mics, the products, the uniforms", "Deux micros, les produits, les uniformes")} className="text-[16px]" />
        </label>
        {isAdmin && (
          <>
            <input type="hidden" name="videographerId" value={who} />
            <People label={t("Videographer", "Vidéaste")} list={videographers} value={who} onChange={setWho} none={t("The one on each video", "Celui de chaque vidéo")} />
          </>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <SubmitButton className="prod-cta" pendingText={t("Booking…", "Réservation…")}>
            {t("Book the shoot", "Réserver le tournage")} <Check size={19} strokeWidth={2.6} aria-hidden />
          </SubmitButton>
          {back("hour")}
        </div>
      </ActionForm>
    </Split>
  );
}
